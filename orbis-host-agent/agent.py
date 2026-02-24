import hashlib
import hmac
import json
import os
import secrets
import subprocess
import time
from collections import OrderedDict
from typing import Dict, Set

from fastapi import FastAPI, HTTPException, Request

APP = FastAPI(title="orbis-host-agent", version="0.1.0")

HOST_ID = (os.getenv("ORBIS_AGENT_HOST_ID") or "unknown-host").strip().lower()
MODE = (os.getenv("ORBIS_AGENT_MODE") or "hetzner").strip().lower()
SIG_MAX_SKEW_SECONDS = int(os.getenv("ORBIS_SIG_MAX_SKEW_SECONDS", "90"))
REQUIRE_KEY_ID = (os.getenv("ORBIS_REQUIRE_KEY_ID", "true").strip().lower() == "true")
KINETIC_WRAPPER = (os.getenv("ORBIS_KINETIC_WRAPPER") or "").strip()

# service hard allowlist: name[:adapter]
# adapter values: systemd, process, kinetic
_ALLOWLIST_RAW = (os.getenv("ORBIS_ALLOWED_SERVICES") or "orbis-cloud.service:systemd,orbis-web:process").split(",")
ALLOWED_SERVICES: Dict[str, str] = {}
for raw in _ALLOWLIST_RAW:
    token = raw.strip()
    if not token:
        continue
    if ":" in token:
        name, adapter = token.split(":", 1)
    else:
        name, adapter = token, ("kinetic" if MODE == "kinetic" else "systemd")
    ALLOWED_SERVICES[name.strip()] = adapter.strip().lower()

# keyring format: {"key-id":{"secret":"...","scopes":["control:service:host:svc"]}}
# default fallback for simple bootstrap.
API_SHARED_SECRET = (os.getenv("ORBIS_API_SHARED_SECRET") or "").strip()
KEYRING: Dict[str, dict] = {}


def _load_keyring() -> Dict[str, dict]:
    path = (os.getenv("ORBIS_KEYRING_JSON") or "").strip()
    if not path:
        return {}
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
            if isinstance(data, dict):
                return data
    except Exception:
        pass
    return {}


KEYRING = _load_keyring()


def _validate_startup_config() -> None:
    if REQUIRE_KEY_ID and not KEYRING:
        raise RuntimeError(
            "ORBIS_REQUIRE_KEY_ID=true but ORBIS_KEYRING_JSON did not load any keys. "
            "Provide a valid keyring file before starting host-agent."
        )

    invalid_keys: list[str] = []
    for kid, entry in KEYRING.items():
        if not isinstance(entry, dict):
            invalid_keys.append(str(kid))
            continue
        secret = str(entry.get("secret") or "").strip()
        scopes = entry.get("scopes")
        parsed_scopes = [str(x).strip() for x in scopes] if isinstance(scopes, list) else []
        if not secret or not parsed_scopes:
            invalid_keys.append(str(kid))

    if invalid_keys:
        raise RuntimeError(
            "Keyring entries missing required fields. Each key requires non-empty secret and scopes list. "
            f"Invalid key IDs: {', '.join(sorted(invalid_keys))}"
        )

    print(
        "[orbis-host-agent] startup auth summary "
        + json.dumps(
            {
                "host": HOST_ID,
                "mode": MODE,
                "requireKeyId": REQUIRE_KEY_ID,
                "allowedServices": sorted(ALLOWED_SERVICES.keys()),
                "keyIds": sorted(KEYRING.keys()),
                "scopeCountByKeyId": {
                    kid: len([str(x).strip() for x in (entry.get("scopes") or []) if str(x).strip()])
                    for kid, entry in KEYRING.items()
                    if isinstance(entry, dict)
                },
            }
        )
    )


_validate_startup_config()

_NONCE_CACHE: "OrderedDict[str, int]" = OrderedDict()
_NONCE_MAX = 10000


def _sha256_hex(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def _hmac_hex(secret_value: str, message: str) -> str:
    return hmac.new(secret_value.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()


def _canonical_path(request: Request) -> str:
    path = request.url.path
    if request.url.query:
        path = f"{path}?{request.url.query}"
    return path


def _scope_allows(scopes: Set[str], needed: str) -> bool:
    return "*" in scopes or needed in scopes


async def _nonce_seen(nonce: str) -> bool:
    now = int(time.time())
    if not nonce or len(nonce) > 128:
        return True
    exp = now + SIG_MAX_SKEW_SECONDS

    # prune stale entries
    for key in list(_NONCE_CACHE.keys()):
        if _NONCE_CACHE[key] < now:
            _NONCE_CACHE.pop(key, None)

    old = _NONCE_CACHE.get(nonce)
    if old and old >= now:
        return True

    _NONCE_CACHE[nonce] = exp
    if len(_NONCE_CACHE) > _NONCE_MAX:
        _NONCE_CACHE.popitem(last=False)
    return False


async def verify_sig_v2(request: Request, body: bytes) -> None:
    key_id = (request.headers.get("X-Orbis-KeyId") or "").strip()
    if REQUIRE_KEY_ID and not key_id:
        raise HTTPException(401, "Missing X-Orbis-KeyId")

    secret = API_SHARED_SECRET
    scopes: Set[str] = set()
    if key_id:
        k = KEYRING.get(key_id)
        if not isinstance(k, dict):
            raise HTTPException(401, "Unknown X-Orbis-KeyId")
        secret = str(k.get("secret") or "").strip()
        if not secret:
            raise HTTPException(401, "KeyId missing secret")
        sc = k.get("scopes")
        if isinstance(sc, list):
            scopes = {str(x).strip() for x in sc if str(x).strip()}
        if not scopes:
            raise HTTPException(403, f"KeyId '{key_id}' has no scopes configured; refusing request.")

    if not secret:
        raise HTTPException(500, "Server missing signing secret")

    ts_s = request.headers.get("X-Orbis-Ts")
    nonce = request.headers.get("X-Orbis-Nonce")
    sig = request.headers.get("X-Orbis-Sig")
    if not ts_s or not nonce or not sig:
        raise HTTPException(401, "Missing signature headers")

    try:
        ts = int(ts_s)
    except Exception:
        raise HTTPException(401, "Invalid X-Orbis-Ts")

    now = int(time.time())
    if abs(now - ts) > SIG_MAX_SKEW_SECONDS:
        raise HTTPException(401, "Request timestamp skew too large")

    if await _nonce_seen(nonce):
        raise HTTPException(401, "Replay detected (nonce already used)")

    body_hash = _sha256_hex(body or b"")
    canon = f"{ts}.{nonce}.{request.method.upper()}.{_canonical_path(request)}.{body_hash}"
    expected = _hmac_hex(secret, canon)
    if not secrets.compare_digest(expected, sig.lower()):
        raise HTTPException(401, "Bad signature")

    request.state.orbis_scopes = scopes


def _require_scope(request: Request, needed: str) -> None:
    scopes = getattr(request.state, "orbis_scopes", set())
    if not _scope_allows(set(scopes), needed):
        raise HTTPException(403, f"Insufficient scope. Required '{needed}'. Update caller keyring scopes for this host/service.")


def _ensure_allowed_service(name: str) -> str:
    adapter = ALLOWED_SERVICES.get(name)
    if not adapter:
        raise HTTPException(403, "Service is not controllable")
    return adapter


def _run(cmd: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


def _systemd_status(name: str) -> dict:
    p = _run(["systemctl", "show", name, "--no-page", "--property", "ActiveState,SubState,UnitFileState"])
    if p.returncode != 0:
        raise HTTPException(502, f"systemctl status failed: {p.stderr.strip() or p.stdout.strip()}")
    data = {"service": name}
    for line in (p.stdout or "").splitlines():
        if "=" in line:
            k, v = line.split("=", 1)
            data[k] = v
    return {"ok": True, "adapter": "systemd", "status": data}


def _process_status(name: str) -> dict:
    p = _run(["pgrep", "-af", name])
    running = p.returncode == 0 and bool((p.stdout or "").strip())
    return {
        "ok": True,
        "adapter": "process",
        "status": {"service": name, "running": running, "matches": (p.stdout or "").splitlines()},
    }


def _kinetic(action: str, name: str) -> dict:
    if not KINETIC_WRAPPER:
        raise HTTPException(500, "ORBIS_KINETIC_WRAPPER is required in kinetic mode")
    p = _run([KINETIC_WRAPPER, action, name])
    if p.returncode != 0:
        raise HTTPException(502, f"kinetic wrapper failed: {p.stderr.strip() or p.stdout.strip()}")
    return {"ok": True, "adapter": "kinetic", "result": (p.stdout or "").strip()}


def _service_action(name: str, action: str, adapter: str) -> dict:
    if adapter == "kinetic":
        return _kinetic(action, name)
    if adapter == "process":
        if action == "status":
            return _process_status(name)
        raise HTTPException(400, "Process adapter only supports status")

    if action == "status":
        return _systemd_status(name)

    p = _run(["systemctl", action, name])
    if p.returncode != 0:
        raise HTTPException(502, f"systemctl {action} failed: {p.stderr.strip() or p.stdout.strip()}")
    return {"ok": True, "adapter": "systemd", "service": name, "action": action}


@APP.get("/control/service/{name}/status")
async def service_status(name: str, request: Request):
    body = b""
    await verify_sig_v2(request, body)
    adapter = _ensure_allowed_service(name)
    _require_scope(request, f"control:service:{HOST_ID}:{name}")
    return _service_action(name, "status", adapter)


@APP.post("/control/service/{name}/restart")
async def service_restart(name: str, request: Request):
    body = await request.body()
    await verify_sig_v2(request, body)
    adapter = _ensure_allowed_service(name)
    _require_scope(request, f"control:service:{HOST_ID}:{name}")
    return _service_action(name, "restart", adapter)


@APP.post("/control/service/{name}/stop")
async def service_stop(name: str, request: Request):
    body = await request.body()
    await verify_sig_v2(request, body)
    adapter = _ensure_allowed_service(name)
    _require_scope(request, f"control:service:{HOST_ID}:{name}")
    return _service_action(name, "stop", adapter)


@APP.post("/control/service/{name}/disable")
async def service_disable(name: str, request: Request):
    body = await request.body()
    await verify_sig_v2(request, body)
    adapter = _ensure_allowed_service(name)
    _require_scope(request, f"control:service:{HOST_ID}:{name}")
    return _service_action(name, "disable", adapter)
