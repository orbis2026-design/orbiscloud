# Orbis Cloud Bot (secure v3) - single file
# - Discord bot (slash commands)
# - FastAPI service for Velocity gating + secure action queue for proxy/agents
#
# Requires Python 3.12+ recommended.

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import ipaddress as _ipaddress
import uuid as uuid_module
import hmac
import json
import logging
import os
import random
import re
import secrets
import string
import time
import sqlite3
import traceback

from datetime import datetime, timezone, timedelta
from typing import Any, Optional, Mapping
from dataclasses import dataclass

import aiosqlite
import discord
from discord import app_commands
from dotenv import load_dotenv
from pathlib import Path

from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse
import uvicorn
import httpx


# ============================================================
# Config
# ============================================================

_env_path = Path(__file__).with_name(".env")
if _env_path.exists():
    load_dotenv(_env_path)
else:
    # Fallback for service managers (NSSM) where the working directory is set to the bot folder.
    load_dotenv()

def _env(name: str, default: Optional[str] = None) -> str:
    v = os.getenv(name)
    if v is None or v == "":
        if default is None:
            raise RuntimeError(f"Missing required env var: {name}")
        return default
    return v

DISCORD_TOKEN = _env("DISCORD_TOKEN")
GUILD_ID = int(_env("GUILD_ID"))
ADMIN_ROLE_ID = int(_env("ADMIN_ROLE_ID"))
SUPPORT_ROLE_ID = int(_env("SUPPORT_ROLE_ID", str(ADMIN_ROLE_ID)))
LINKED_ROLE_ID = int(os.getenv("LINKED_ROLE_ID") or "0")
OWNER_DISCORD_IDS = set(int(x.strip()) for x in _env("OWNER_DISCORD_IDS", "").split(",") if x.strip().isdigit())

print(
    "[Orbis] startup env validation "
    f"owner_id_count={len(OWNER_DISCORD_IDS)} "
    f"admin_role_configured={ADMIN_ROLE_ID > 0}"
)

API_BIND_HOST = _env("API_BIND_HOST", "127.0.0.1")
API_BIND_PORT = int(_env("API_BIND_PORT", "8765"))
API_SHARED_SECRET = _env("API_SHARED_SECRET")
ALLOW_LEGACY_SIG = _env("ALLOW_LEGACY_SIG", "false").lower() == "true"  # keep off unless explicitly enabled

# Multi-key auth (recommended): provide ORBIS_KEYRING_JSON to scope clients (proxy/agents/storefront).
# If REQUIRE_KEY_ID=true, X-Orbis-KeyId is mandatory for Signature v2 requests.
REQUIRE_KEY_ID = _env("REQUIRE_KEY_ID", "true").lower() == "true"
ORBIS_KEYRING_JSON = (os.getenv("ORBIS_KEYRING_JSON") or "").strip()
KEYRING: dict[str, dict[str, Any]] = {}
if ORBIS_KEYRING_JSON:
    with contextlib.suppress(Exception):
        v = json.loads(ORBIS_KEYRING_JSON)
        if isinstance(v, dict):
            KEYRING = v

# Tebex: if true, require basket custom.orbis_uuid for fulfillment (recommended when using Orbis storefront).
TEBEX_REQUIRE_CUSTOM_UUID = _env("TEBEX_REQUIRE_CUSTOM_UUID", "true").lower() == "true"

SIG_MAX_SKEW_SECONDS = int(_env("SIG_MAX_SKEW_SECONDS", "120"))
NONCE_TTL_SECONDS = int(_env("NONCE_TTL_SECONDS", "600"))
NONCE_DB_MODE = _env("NONCE_DB_MODE", "buffered").strip().lower()  # off|buffered|full

DB_PATH = _env("DB_PATH", r"C:\orbis-bot\orbis.db")

TICKET_CATEGORY_ID = int(os.getenv("TICKET_CATEGORY_ID") or "0")
TICKET_LOG_CHANNEL_ID = int(os.getenv("TICKET_LOG_CHANNEL_ID") or "0")
GIVEAWAY_LOG_CHANNEL_ID = int(os.getenv("GIVEAWAY_LOG_CHANNEL_ID") or "0")


# Ticket inactivity automation (stability > features; safe defaults off)
TICKET_AUTOCLOSE_ENABLED = (os.getenv("TICKET_AUTOCLOSE_ENABLED") or "false").lower() == "true"
TICKET_AUTOCLOSE_HOURS = int(os.getenv("TICKET_AUTOCLOSE_HOURS") or "72")
TICKET_REMINDER_HOURS = int(os.getenv("TICKET_REMINDER_HOURS") or "48")
TICKET_WATCH_INTERVAL_SECONDS = int(os.getenv("TICKET_WATCH_INTERVAL_SECONDS") or "60")


LINK_LOG_CHANNEL_ID = int(os.getenv("LINK_LOG_CHANNEL_ID") or "0")
AUTH_CHALLENGE_FALLBACK_CHANNEL_ID = int(os.getenv("AUTH_CHALLENGE_FALLBACK_CHANNEL_ID") or "0")
IP_SESSION_CACHE_TTL_HOURS = int(os.getenv("IP_SESSION_CACHE_TTL_HOURS") or "12")
AUTH_CHALLENGE_RATE_LIMIT_SECONDS = int(os.getenv("AUTH_CHALLENGE_RATE_LIMIT_SECONDS") or "10")

STATUS_SERVERS_RAW = os.getenv("STATUS_SERVERS", "").strip()
STATUS_SERVERS_OVERRIDE = [s.strip().lower() for s in STATUS_SERVERS_RAW.split(",") if s.strip()] if STATUS_SERVERS_RAW else []
STATUS_UP_SECONDS = int(os.getenv("STATUS_UP_SECONDS") or "45")
STATUS_TPS_WARN = float(os.getenv("STATUS_TPS_WARN") or "18.0")
STATUS_MSPT_WARN = float(os.getenv("STATUS_MSPT_WARN") or "50.0")

ACTION_LEASE_SECONDS = int(_env("ACTION_LEASE_SECONDS", "30"))
ACTION_POLL_DEFAULT_LIMIT = int(_env("ACTION_POLL_DEFAULT_LIMIT", "10"))

HB_DB_WRITE_MIN_SECONDS = int(_env("HB_DB_WRITE_MIN_SECONDS", "15"))  # rate-limit DB heartbeat writes

# Maintenance hardening (optional): toggle Paper whitelist via agent when maintenance changes
MAINTENANCE_WHITELIST_MODE = (os.getenv('MAINTENANCE_WHITELIST_MODE') or '').strip().lower() in ('1','true','yes','y','on')
MAINTENANCE_WHITELIST_ON_CMD = (os.getenv('MAINTENANCE_WHITELIST_ON_CMD') or 'whitelist on').strip()
MAINTENANCE_WHITELIST_OFF_CMD = (os.getenv('MAINTENANCE_WHITELIST_OFF_CMD') or 'whitelist off').strip()
MAINTENANCE_WHITELIST_EXACT = (os.getenv('MAINTENANCE_WHITELIST_EXACT') or '').strip().lower() in ('1','true','yes','y','on')



# Maintenance authorization (Discord roles -> maintenance bypass)
# - Used for Velocity maintenance gating decisions AND optional Paper whitelist auto-sync.
MAINTENANCE_ALLOWED_ROLE_IDS = {int(x.strip()) for x in (os.getenv("MAINTENANCE_ALLOWED_ROLE_IDS") or str(ADMIN_ROLE_ID)).split(",") if x.strip().isdigit()}

# Auto-whitelist linked members who hold a maintenance-allowed role (defaults on when whitelist hardening is enabled)
_admin_auto = (os.getenv("ADMIN_AUTO_WHITELIST") or "").strip().lower()
ADMIN_AUTO_WHITELIST = (_admin_auto in ("1","true","yes","y","on")) if _admin_auto else MAINTENANCE_WHITELIST_MODE

ADMIN_AUTO_WHITELIST_REMOVE_ON_LOSS = (os.getenv("ADMIN_AUTO_WHITELIST_REMOVE_ON_LOSS") or "false").lower() == "true"
WHITELIST_ADD_CMD_TEMPLATE = (os.getenv("WHITELIST_ADD_CMD_TEMPLATE") or "whitelist add {player}").strip()
WHITELIST_REMOVE_CMD_TEMPLATE = (os.getenv("WHITELIST_REMOVE_CMD_TEMPLATE") or "whitelist remove {player}").strip()
WHITELIST_SYNC_COOLDOWN_SECONDS = int(os.getenv("WHITELIST_SYNC_COOLDOWN_SECONDS") or "300")
DISCORD_ROLE_CACHE_MAX_AGE_SECONDS = int(os.getenv("DISCORD_ROLE_CACHE_MAX_AGE_SECONDS") or "600")

TEBEX_WEBHOOK_SECRET = os.getenv("TEBEX_WEBHOOK_SECRET") or ""

CONFIG_SIGNING_KEY_ID = _env("CONFIG_SIGNING_KEY_ID", "config-v1")
CONFIG_SIGNING_SECRET = _env("CONFIG_SIGNING_SECRET", API_SHARED_SECRET)
SENSITIVE_ACTION_SCOPES = {
    s.strip().lower()
    for s in (os.getenv("SENSITIVE_ACTION_SCOPES") or "sensitive,security,permissions,whitelist,ban").split(",")
    if s.strip()
}



CONFIG_POLL_MIN_SECONDS = int(_env("CONFIG_POLL_MIN_SECONDS", "5"))
CONFIG_POLL_MAX_SECONDS = int(_env("CONFIG_POLL_MAX_SECONDS", "300"))
CONFIG_EXPIRES_IN_SECONDS = int(_env("CONFIG_EXPIRES_IN_SECONDS", "3600"))

CONFIG_MANIFEST_SCHEMA: dict[str, Any] = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "required": ["version", "serverName", "endpoints", "keyId", "polling", "expiresAt", "signature"],
    "properties": {
        "version": {"type": "integer", "minimum": 1},
        "serverName": {"type": "string", "minLength": 1},
        "endpoints": {"type": "object"},
        "keyId": {"type": "string", "minLength": 1},
        "polling": {
            "type": "object",
            "required": ["intervalSeconds", "jitterSeconds"],
            "properties": {
                "intervalSeconds": {"type": "integer", "minimum": 1},
                "jitterSeconds": {"type": "integer", "minimum": 0},
            },
        },
        "expiresAt": {"type": "string", "format": "date-time"},
        "signature": {"type": "string", "minLength": 16},
    },
}


TEBEX_LOG_CHANNEL_ID = int(os.getenv("TEBEX_LOG_CHANNEL_ID") or "0")
TEBEX_IP_ENFORCE = (os.getenv("TEBEX_IP_ENFORCE") or "false").lower() == "true"
TEBEX_ALLOWED_IPS = {ip.strip() for ip in (os.getenv("TEBEX_ALLOWED_IPS") or "18.209.80.3,54.87.231.232").split(",") if ip.strip()}

TEBEX_MAP_PATH = Path(__file__).with_name("tebex_map.json")
TEBEX_POLICY_PATH = Path(__file__).with_name("tebex_policy.json")
TEBEX_POLICY_COOLDOWN_SECONDS = int(os.getenv("TEBEX_POLICY_COOLDOWN_SECONDS") or "300")

# Social + Rewards configuration (file-driven to reduce bot updates)
FEATURES_PATH = Path(__file__).with_name("features.json")
REWARDS_PATH = Path(__file__).with_name("rewards.json")

SOCIAL_DEFAULT_PARTY_MAX = int(os.getenv("SOCIAL_DEFAULT_PARTY_MAX") or "6")
SOCIAL_CFG: dict[str, Any] = {}
REWARDS_CFG: list[dict[str, Any]] = []

DEFAULT_TEBEX_POLICY: dict[str, Any] = {
    "webhook_mode": "enabled",
    "strict_uuid_required": bool(TEBEX_REQUIRE_CUSTOM_UUID),
    "replay_lock_behavior": "enforce",
    "cooldown_seconds": TEBEX_POLICY_COOLDOWN_SECONDS,
    "updated_at": None,
    "updated_by": None,
}
TEBEX_POLICY_STATE: dict[str, Any] = dict(DEFAULT_TEBEX_POLICY)
TEBEX_POLICY_LAST_GOOD: dict[str, Any] = dict(DEFAULT_TEBEX_POLICY)
TEBEX_POLICY_LOCK = asyncio.Lock()




# ============================================================
# UI Kit (minimalism + pastel embeds)
# - Public/log: embeds with pastel accents
# - Ephemeral: compact Markdown cards
# ============================================================

UI_ICONS = {
    "ok": "✅",
    "warn": "⚠️",
    "err": "❌",
    "link": "🔗",
    "ticket": "🎟️",
    "giveaway": "🎁",
    "status": "🧭",
    "admin": "🧰",
    "online": "🟢",
    "degraded": "🟡",
    "offline": "🔴",
    "maint": "⚪",
}

UI_COLORS: dict[str, discord.Color] = {
    # Pastel accents inspired by Orbis palette
    "link": discord.Color.from_rgb(142, 220, 255),       # #8EDCFF
    "ticket": discord.Color.from_rgb(168, 255, 227),     # #A8FFE3
    "giveaway": discord.Color.from_rgb(255, 179, 199),   # #FFB3C7
    "status": discord.Color.from_rgb(159, 183, 255),     # #9FB7FF
    "admin": discord.Color.from_rgb(211, 182, 255),      # #D3B6FF
    "success": discord.Color.from_rgb(134, 239, 172),    # #86EFAC
    "warn": discord.Color.from_rgb(253, 230, 138),       # #FDE68A
    "error": discord.Color.from_rgb(253, 164, 175),      # #FDA4AF
    "neutral": discord.Color.from_rgb(196, 199, 208),    # calm gray
}


def ui_color(kind: str) -> discord.Color:
    return UI_COLORS.get(kind, UI_COLORS["neutral"])


def ui_code(v: object) -> str:
    return f"`{v}`"


def ui_md_card(title: str, lines: list[str]) -> str:
    body = "\n".join(lines).strip()
    return f"{title}\n>>> {body}" if body else title


def ui_embed(kind: str, title: str, description: str | None = None) -> discord.Embed:
    e = discord.Embed(
        title=truncate(title, 256),
        description=(truncate(description, 2000) if description else None),
        color=ui_color(kind),
    )
    return e

def ui_action_card(
    title: str,
    action_id: int,
    typ: str,
    server: str,
    status: str,
    result: str | None = None,
    error: str | None = None,
    extra: list[str] | None = None,
    hint: str | None = None,
) -> str:
    # Keep this self-contained (UI kit loads before helpers like truncate()).
    def _short(v: object, n: int = 240) -> str:
        s = str(v)
        return s if len(s) <= n else (s[: n - 1] + "…")

    lines: list[str] = [
        f"**id:** {ui_code(action_id)}",
        f"**type:** {ui_code(typ)}",
        f"**server:** {ui_code(server)}",
        f"**status:** {ui_code(status)}",
    ]
    if result:
        lines.append(f"**result:** {ui_code(_short(result))}")
    if error:
        lines.append(f"**error:** {ui_code(_short(error))}")
    if extra:
        lines.extend(extra)
    if hint:
        lines.append(f"**hint:** {hint}")
    return ui_md_card(title, lines)


# ============================================================
# Social/Rewards config (file-driven)
# ============================================================



def _policy_value_hash(policy: dict[str, Any]) -> str:
    payload = {
        "webhook_mode": policy.get("webhook_mode"),
        "strict_uuid_required": bool(policy.get("strict_uuid_required")),
        "replay_lock_behavior": policy.get("replay_lock_behavior"),
        "cooldown_seconds": int(policy.get("cooldown_seconds") or TEBEX_POLICY_COOLDOWN_SECONDS),
    }
    canon = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canon.encode("utf-8")).hexdigest()


def _normalize_tebex_policy(raw: dict[str, Any] | None) -> dict[str, Any]:
    src = raw if isinstance(raw, dict) else {}
    mode = str(src.get("webhook_mode") or "enabled").strip().lower()
    if mode not in {"enabled", "paused"}:
        mode = "enabled"
    replay = str(src.get("replay_lock_behavior") or "enforce").strip().lower()
    if replay not in {"enforce", "log_only"}:
        replay = "enforce"
    cooldown = src.get("cooldown_seconds")
    if not isinstance(cooldown, int) or cooldown < 0:
        cooldown = TEBEX_POLICY_COOLDOWN_SECONDS
    return {
        "webhook_mode": mode,
        "strict_uuid_required": bool(src.get("strict_uuid_required", TEBEX_REQUIRE_CUSTOM_UUID)),
        "replay_lock_behavior": replay,
        "cooldown_seconds": cooldown,
        "updated_at": src.get("updated_at"),
        "updated_by": src.get("updated_by"),
    }


def _load_tebex_policy_file() -> tuple[dict[str, Any], dict[str, Any]]:
    if not TEBEX_POLICY_PATH.exists():
        d = dict(DEFAULT_TEBEX_POLICY)
        return d, d
    try:
        raw = json.loads(TEBEX_POLICY_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, dict) and "current" in raw:
            current = _normalize_tebex_policy(raw.get("current") if isinstance(raw.get("current"), dict) else {})
            last_good = _normalize_tebex_policy(raw.get("last_good") if isinstance(raw.get("last_good"), dict) else current)
            return current, last_good
        current = _normalize_tebex_policy(raw if isinstance(raw, dict) else {})
        return current, current
    except Exception:
        d = dict(DEFAULT_TEBEX_POLICY)
        return d, d


def _persist_tebex_policy(current: dict[str, Any], last_good: dict[str, Any]) -> None:
    payload = {
        "current": _normalize_tebex_policy(current),
        "last_good": _normalize_tebex_policy(last_good),
        "saved_at": now_ts(),
    }
    TEBEX_POLICY_PATH.write_text(json.dumps(payload, indent=2, sort_keys=True), encoding="utf-8")


def get_tebex_policy() -> dict[str, Any]:
    return dict(TEBEX_POLICY_STATE)


def load_tebex_policy() -> None:
    global TEBEX_POLICY_STATE, TEBEX_POLICY_LAST_GOOD
    current, last_good = _load_tebex_policy_file()
    TEBEX_POLICY_STATE = current
    TEBEX_POLICY_LAST_GOOD = last_good
    if not TEBEX_POLICY_PATH.exists():
        _persist_tebex_policy(TEBEX_POLICY_STATE, TEBEX_POLICY_LAST_GOOD)


def tebex_policy_requires_uuid() -> bool:
    return bool(TEBEX_POLICY_STATE.get("strict_uuid_required", True))
def _load_json_file(path: Path, default: Any) -> Any:
    try:
        if not path.exists():
            return default
        raw = path.read_text(encoding="utf-8")
        obj = json.loads(raw)
        return obj if obj is not None else default
    except Exception as e:
        print(f"[Orbis] config load failed: {path.name}: {e!r}")
        return default

def reload_social_configs() -> None:
    """Reload file-driven social/reward definitions without restarting the bot."""
    global SOCIAL_CFG, REWARDS_CFG
    SOCIAL_CFG = _load_json_file(FEATURES_PATH, {}) if FEATURES_PATH else {}
    raw_rewards = _load_json_file(REWARDS_PATH, [])
    if isinstance(raw_rewards, list):
        REWARDS_CFG = [r for r in raw_rewards if isinstance(r, dict)]
    else:
        REWARDS_CFG = []

# ============================================================
# Helpers
# ============================================================

# Rate-limit tracker for 2FA challenge creation (keyed by IP or Discord ID)
_challenge_rate_limits: dict[str, float] = {}

def utcnow() -> datetime:
    return datetime.now(timezone.utc)

def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def hmac_hex(secret: str, msg: str) -> str:
    return hmac.new(secret.encode("utf-8"), msg.encode("utf-8"), hashlib.sha256).hexdigest()

def normalize_uuid(u: str) -> str:
    u = u.strip().lower()
    if re.fullmatch(r"[0-9a-f]{32}", u):
        return f"{u[0:8]}-{u[8:12]}-{u[12:16]}-{u[16:20]}-{u[20:32]}"
    return u

def normalize_ip(raw: str) -> str:
    """Canonicalize an IP address string for consistent storage and comparison.

    - Strips IPv4-mapped IPv6 prefixes (::ffff:1.2.3.4 → 1.2.3.4).
    - Compresses IPv6 addresses.
    - Falls back to the raw string if parsing fails (should never happen in practice).
    """
    if not raw:
        return raw
    try:
        addr = _ipaddress.ip_address(raw.strip())
        if isinstance(addr, _ipaddress.IPv6Address) and addr.ipv4_mapped:
            return str(addr.ipv4_mapped)
        return addr.compressed
    except ValueError:
        return raw.strip()

def is_uuid(u: str) -> bool:
    u = normalize_uuid(u)
    return bool(re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", u))

def _offline_uuid(username: str) -> str:
    """Compute the offline (cracked) UUID for a Minecraft username.
    Matches Minecraft's OfflinePlayer UUID derivation: MD5 of "OfflinePlayer:<name>", version 3."""
    raw = hashlib.md5(f"OfflinePlayer:{username}".encode()).digest()
    return str(uuid_module.UUID(bytes=raw, version=3))

def short_code(n: int = 6) -> str:
    alphabet = string.ascii_uppercase + string.digits
    alphabet = alphabet.replace("O", "").replace("0", "").replace("I", "").replace("1", "")
    return "".join(secrets.choice(alphabet) for _ in range(n))

def parse_duration(s: str) -> int:
    s = s.strip().lower()
    m = re.fullmatch(r"(\d+)\s*([smhd])", s)
    if not m:
        raise ValueError("Invalid duration format. Use like 10m, 2h, 1d.")
    n = int(m.group(1))
    unit = m.group(2)
    mult = {"s": 1, "m": 60, "h": 3600, "d": 86400}[unit]
    return n * mult


def format_duration(seconds: int) -> str:
    seconds = max(0, int(seconds))
    m, s = divmod(seconds, 60)
    h, m = divmod(m, 60)
    d, h = divmod(h, 24)
    if d:
        return f"{d}d {h}h"
    if h:
        return f"{h}h {m}m"
    if m:
        return f"{m}m {s}s"
    return f"{s}s"

def truncate(s: str, n: int = 1800) -> str:
    if len(s) <= n:
        return s
    return s[: n - 1] + "…"


# Validation (keep macros safe and non-ambiguous)
IGN_RE = re.compile(r"^[A-Za-z0-9_]{3,16}$")
GROUP_RE = re.compile(r"^[a-z0-9_\-]{1,32}$")

def sanitize_single_line(s: str, max_len: int = 160) -> str:
    s = (s or "").replace("\n", " ").replace("\r", " ").strip()
    s = re.sub(r"\s{2,}", " ", s)
    return s[:max_len]

def validate_ign(name: str) -> str | None:
    name = (name or "").strip()
    return name if IGN_RE.fullmatch(name) else None

def validate_group(group: str) -> str | None:
    g = (group or "").strip().lower()
    return g if GROUP_RE.fullmatch(g) else None

def escape_lp_quoted(s: str, max_len: int = 128) -> str:
    # LuckPerms allows quoted strings; strip hard quotes to avoid breaking args.
    s = sanitize_single_line(s, max_len=max_len)
    return s.replace('"', "'")
# ============================================================
# Tebex (webhooks + role sync)
# ============================================================

TEBEX_MAP: dict[str, Any] = {"products": {}}

def load_tebex_map() -> None:
    """
    Loads tebex_map.json if present.
    Format:
      {
        "products": {
          "4": { "roles_add": [123], "roles_remove": [], "server_actions": [ ... ] },
          "Example Package": { ... }  // optional name key fallback
        }
      }
    """
    global TEBEX_MAP
    if not TEBEX_MAP_PATH.exists():
        TEBEX_MAP = {"products": {}}
        return
    try:
        raw = json.loads(TEBEX_MAP_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, dict) and isinstance(raw.get("products"), dict):
            TEBEX_MAP = raw
        else:
            TEBEX_MAP = {"products": {}}
    except Exception:
        TEBEX_MAP = {"products": {}}

def tebex_expected_x_signature(body: bytes, secret: str) -> str:
    # Tebex "X-Signature" = HMAC-SHA256(secret, SHA256(body_hex))  (body hash is hex string)
    body_hash = hashlib.sha256(body).hexdigest()
    return hmac.new(secret.encode("utf-8"), body_hash.encode("utf-8"), hashlib.sha256).hexdigest()

def tebex_expected_x_tebex_signature(body: bytes, secret: str) -> str:
    # Older / affiliate docs: HMAC-SHA256(secret, raw_body)
    return hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

def tebex_verify_signature(headers: Mapping[str, str], body: bytes) -> bool:
    if not TEBEX_WEBHOOK_SECRET:
        return False
    x_sig = (headers.get("X-Signature") or headers.get("x-signature") or "").strip()
    if x_sig:
        expected = tebex_expected_x_signature(body, TEBEX_WEBHOOK_SECRET)
        return secrets.compare_digest(x_sig.lower(), expected.lower())

    x_tsig = (headers.get("X-Tebex-Signature") or headers.get("x-tebex-signature") or "").strip()
    if x_tsig:
        expected = tebex_expected_x_tebex_signature(body, TEBEX_WEBHOOK_SECRET)
        return secrets.compare_digest(x_tsig.lower(), expected.lower())

    return False

async def tebex_event_try_insert(event_id: str, event_type: str, raw_json: str) -> bool:
    """
    Idempotency: returns True if inserted, False if already existed.
    """
    now = now_ts()
    try:
        await DB.execute(
            "INSERT INTO tebex_events(id, type, received_at, status, raw_json) VALUES(?,?,?,?,?)",
            (event_id, event_type, now, "received", raw_json),
        )
        await DB.commit()
        return True
    except Exception:
        # likely UNIQUE constraint
        return False

async def tebex_event_update(event_id: str, status: str, summary: str | None = None) -> None:
    await DB.execute(
        "UPDATE tebex_events SET status=?, processed_at=?, summary=? WHERE id=?",
        (status, now_ts(), summary, event_id),
    )
    await DB.commit()

async def tebex_fulfillment_add(event_id: str, product_id: int | None, product_name: str | None,
                                ign: str | None, uuid: str | None, discord_id: int | None,
                                status: str, detail: str | None) -> None:
    t = now_ts()
    await DB.execute(
        "INSERT INTO tebex_fulfillments(event_id, product_id, product_name, ign, uuid, discord_id, status, detail, created_at, updated_at) "
        "VALUES(?,?,?,?,?,?,?,?,?,?)",
        (event_id, product_id, product_name, ign, uuid, discord_id, status, detail, t, t),
    )
    await DB.commit()

async def log_tebex(message: str) -> None:
    if not TEBEX_LOG_CHANNEL_ID or not client.is_ready():
        return
    try:
        ch = client.get_channel(TEBEX_LOG_CHANNEL_ID) or await client.fetch_channel(TEBEX_LOG_CHANNEL_ID)
        if ch:
            await asyncio.wait_for(ch.send(message), timeout=3.0)
    except Exception:
        pass

async def apply_roles(discord_id: int, role_ids_add: list[int], role_ids_remove: list[int]) -> str:
    """
    Returns a short status string.
    """
    guild = client.get_guild(GUILD_ID) if GUILD_ID else None
    if guild is None:
        return "no_guild"
    member = guild.get_member(discord_id)
    if member is None:
        try:
            member = await asyncio.wait_for(guild.fetch_member(discord_id), timeout=3.0)
        except Exception:
            return "member_not_found"

    add_roles = [guild.get_role(rid) for rid in role_ids_add if rid]
    rem_roles = [guild.get_role(rid) for rid in role_ids_remove if rid]
    add_roles = [r for r in add_roles if r is not None]
    rem_roles = [r for r in rem_roles if r is not None]

    try:
        if add_roles:
            await asyncio.wait_for(member.add_roles(*add_roles, reason="Tebex purchase"), timeout=5.0)
        if rem_roles:
            await asyncio.wait_for(member.remove_roles(*rem_roles, reason="Tebex purchase"), timeout=5.0)
        return "roles_ok"
    except Exception:
        return "roles_failed"


async def process_tebex_event(event_id: str, payload: dict[str, Any]) -> None:
    """
    Background handler. Keep fast and resilient; never raise.
    """
    try:
        et = str(payload.get("type") or "")
        subj = payload.get("subject") if isinstance(payload.get("subject"), dict) else {}
        if et == "payment.completed":
            # Storefront-only enforcement: require basket custom.orbis_uuid.
            # This prevents spoofed identities from classic Tebex store checkouts.
            payment_custom = _tebex_pick_custom(subj)
            custom_uuid = _tebex_custom_uuid(payment_custom)
            if tebex_policy_requires_uuid() and not custom_uuid:
                await tebex_event_update(event_id, "rejected", "missing custom.orbis_uuid")
                await tebex_fulfillment_add(event_id, None, None, None, None, None, "rejected", "missing custom.orbis_uuid")
                await log_tebex(f"⛔ Tebex: payment.completed `{event_id}` rejected (missing custom.orbis_uuid)")
                return

            await process_tebex_payment_completed(event_id, subj)
            await tebex_event_update(event_id, "processed", "payment.completed")
            return

        # Minimal handling for now (audit + log only)
        await log_tebex(f"🧾 Tebex: `{et}` (event `{event_id}`) received (no automation).")
        await tebex_event_update(event_id, "ignored", et)
    except Exception as e:
        with contextlib.suppress(Exception):
            await tebex_event_update(event_id, "error", f"{type(e).__name__}: {e}")
        await log_tebex(f"⚠️ Tebex: event `{event_id}` failed: `{type(e).__name__}: {e}`")

def _tebex_pick_ign(payment: dict[str, Any], product: dict[str, Any]) -> str | None:
    # Prefer product.username.username, fallback to customer.username.username
    try:
        pu = product.get("username") if isinstance(product.get("username"), dict) else {}
        cu = payment.get("customer", {}).get("username") if isinstance(payment.get("customer", {}), dict) else {}
        ign = (pu.get("username") or cu.get("username") or "").strip()
        return ign or None
    except Exception:
        return None


def _tebex_pick_custom(payment: dict[str, Any], product: dict[str, Any] | None = None) -> dict[str, Any]:
    """
    Best-effort extraction of basket-level custom fields.

    Orbis storefront sets:
      custom.orbis_uuid
      custom.orbis_discord_id
      custom.orbis_ign

    Tebex payload shapes can vary between classic webstore and headless baskets.
    We search common locations (payment root, basket/order/customer, and per-product).
    """

    def _as_dict(x: Any) -> dict[str, Any] | None:
        return x if isinstance(x, dict) else None

    cand_paths: list[dict[str, Any] | None] = [
        _as_dict(payment.get("custom")),
        _as_dict((_as_dict(payment.get("basket")) or {}).get("custom")),
        _as_dict((_as_dict(payment.get("order")) or {}).get("custom")),
        _as_dict((_as_dict(payment.get("transaction")) or {}).get("custom")),
        _as_dict((_as_dict(payment.get("customer")) or {}).get("custom")),
        _as_dict((_as_dict(payment.get("data")) or {}).get("custom")),
        _as_dict((_as_dict(payment.get("payload")) or {}).get("custom")),
    ]

    if isinstance(product, dict):
        cand_paths.extend([
            _as_dict(product.get("custom")),
            _as_dict((_as_dict(product.get("basket")) or {}).get("custom")),
            _as_dict((_as_dict(product.get("order")) or {}).get("custom")),
        ])

    for cand in cand_paths:
        if isinstance(cand, dict) and cand:
            return cand

    # As a last resort, scan shallowly for any dict containing "orbis_uuid"
    # (avoid full recursion to keep runtime bounded).
    for k in ("basket", "order", "transaction", "customer", "data", "payload"):
        d = _as_dict(payment.get(k))
        if not d:
            continue
        for kk, vv in d.items():
            if isinstance(vv, dict) and ("orbis_uuid" in vv or "orbis_discord_id" in vv or "orbis_ign" in vv):
                return vv

    return {}

def _tebex_custom_uuid(custom: dict[str, Any]) -> str | None:
    for k in ("orbis_uuid", "uuid", "player_uuid", "mc_uuid"):
        v = str(custom.get(k) or "").strip()
        if v:
            u = normalize_uuid(v)
            if is_uuid(u):
                return u
    return None

def _tebex_custom_discord_id(custom: dict[str, Any]) -> int | None:
    for k in ("orbis_discord_id", "discord_id", "discordId"):
        v = custom.get(k)
        if v is None:
            continue
        s = str(v).strip()
        if s.isdigit():
            try:
                return int(s)
            except Exception:
                return None
    return None

def _tebex_custom_ign(custom: dict[str, Any]) -> str | None:
    for k in ("orbis_ign", "ign", "username", "mc_username"):
        v = str(custom.get(k) or "").strip()
        if v:
            return validate_ign(v) or None
    return None

def _tebex_product_cfg(product_id: int | None, product_name: str | None) -> dict[str, Any] | None:
    prods = TEBEX_MAP.get("products") if isinstance(TEBEX_MAP.get("products"), dict) else {}
    if product_id is not None:
        cfg = prods.get(str(product_id))
        if isinstance(cfg, dict):
            return cfg
    if product_name:
        cfg = prods.get(product_name)
        if isinstance(cfg, dict):
            return cfg
    return None

def _render_placeholders(obj: Any, ctx: dict[str, str]) -> Any:
    if isinstance(obj, str):
        out = obj
        for k, v in ctx.items():
            out = out.replace("{"+k+"}", v)
        return out
    if isinstance(obj, dict):
        return {k: _render_placeholders(v, ctx) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_render_placeholders(v, ctx) for v in obj]
    return obj

def _command_denylisted(cmd: str) -> bool:
    c = (cmd or "").strip().lower()
    deny = ("stop", "reload", "restart", "paper:reload", "minecraft:reload", "timings reset", "save-all flush")
    if c in deny:
        return True
    return any(c.startswith(d + " ") for d in deny)

async def _tebex_queue_server_actions(server_actions: list[dict[str, Any]], ctx: dict[str, str]) -> list[int]:
    ids: list[int] = []
    for a in server_actions:
        if not isinstance(a, dict):
            continue
        server = str(a.get("server") or "").strip().lower()
        typ = str(a.get("type") or "").strip().upper()
        payload = a.get("payload") if isinstance(a.get("payload"), dict) else {}
        if not server or not typ:
            continue
        if typ not in {"EXEC", "SEND", "KICK", "BAN", "UNBAN"}:
            continue

        payload2 = _render_placeholders(payload, ctx)
        if typ == "EXEC":
            cmd = str(payload2.get("command") or "").strip()
            if not cmd or _command_denylisted(cmd):
                continue
            # keep automation strict by default
            if not (cmd.lower().startswith("lp ") or cmd.lower().startswith("luckperms ") or cmd.lower().startswith("say ") or cmd.lower().startswith("whitelist ")):
                continue
            payload2["command"] = cmd

        if ctx.get("trace_id"):
            payload2["trace_id"] = str(ctx.get("trace_id"))

        try:
            action_id = await enqueue_action(server, typ, payload2, created_by=None)
            if action_id:
                ids.append(action_id)
        except Exception:
            continue
    return ids

async def process_tebex_payment_completed(event_id: str, payment: dict[str, Any]) -> None:
    products = payment.get("products") if isinstance(payment.get("products"), list) else []
    if not products:
        await log_tebex(f"🧾 Tebex: payment.completed `{event_id}` (no products?)")
        return

    # Basket-level custom fields (preferred for secure fulfillment)
    payment_custom = _tebex_pick_custom(payment)
    custom_uuid = _tebex_custom_uuid(payment_custom)
    custom_discord_id = _tebex_custom_discord_id(payment_custom)
    custom_ign = _tebex_custom_ign(payment_custom)

    for prod in products:
        if not isinstance(prod, dict):
            continue

        product_id = prod.get("id")
        product_id = int(product_id) if isinstance(product_id, int) or (isinstance(product_id, str) and str(product_id).isdigit()) else None
        product_name = str(prod.get("name") or "").strip() or None
        ign = _tebex_pick_ign(payment, prod)
        ign = validate_ign(ign) if ign else None

        cfg = _tebex_product_cfg(product_id, product_name)
        if not cfg:
            await tebex_fulfillment_add(event_id, product_id, product_name, ign, None, None, "ignored", "no mapping")
            continue        # Resolve identity (secure-first):
        # 1) prefer basket custom.orbis_uuid (set by Orbis storefront)
        # 2) fallback to IGN -> UUID lookup (legacy)
        uuid = custom_uuid or None
        if not uuid:
            # Try per-product custom as well (edge cases)
            prod_custom = _tebex_pick_custom(payment, prod)
            uuid = _tebex_custom_uuid(prod_custom) or None
        if not uuid and ign:
            _nm, _uuid, _src = await mc_lookup_name(ign)
            uuid = _uuid

        if tebex_policy_requires_uuid() and not custom_uuid:
            # If you're using the Orbis storefront, missing custom UUID usually means spoofable identity.
            # Fail safely for mapped products.
            await tebex_fulfillment_add(event_id, product_id, product_name, ign, uuid, None, "error", "missing custom.orbis_uuid")
            continue

        # Prefer custom IGN if present (helps with logs/placeholder rendering)
        if custom_ign and not ign:
            ign = custom_ign

        # Resolve linked Discord ID from DB (authoritative)
        db_discord_id = None
        if uuid:
            row = await db_fetchone("SELECT discord_id FROM access WHERE uuid=? AND linked=1", (uuid,))
            if row:
                db_discord_id = int(row["discord_id"]) if row["discord_id"] else None

        # If storefront provided a discord id, require it to match the linked record (if any).
        discord_id = db_discord_id
        if custom_discord_id is not None:
            if db_discord_id is not None and int(custom_discord_id) != int(db_discord_id):
                await tebex_fulfillment_add(event_id, product_id, product_name, ign, uuid, db_discord_id, "error", "discord_id mismatch vs linked record")
                continue
            discord_id = int(custom_discord_id)

        roles_add = [int(x) for x in (cfg.get("roles_add") or []) if str(x).isdigit()]
        roles_remove = [int(x) for x in (cfg.get("roles_remove") or []) if str(x).isdigit()]
        server_actions = cfg.get("server_actions") if isinstance(cfg.get("server_actions"), list) else []

        # Role sync
        role_status = "skipped"
        if discord_id and (roles_add or roles_remove):
            role_status = await apply_roles(discord_id, roles_add, roles_remove)
        elif roles_add or roles_remove:
            role_status = "no_link"

        ctx = {
            "trace_id": f"tebex_{event_id}",
            "ign": ign or "",
            "uuid": uuid or "",
            "discord_id": str(discord_id or ""),
            "product_id": str(product_id or ""),
            "product_name": product_name or "",
        }
        action_ids = []
        if server_actions:
            action_ids = await _tebex_queue_server_actions(server_actions, ctx)

        detail = f"roles={role_status}, actions={action_ids}" if action_ids else f"roles={role_status}"
        await tebex_fulfillment_add(event_id, product_id, product_name, ign, uuid, discord_id, "processed", detail)

        # Log
        who = f"`{ign}`" if ign else "(unknown player)"
        mapped = f"{product_name or product_id}"
        msg = f"💳 Tebex: {who} bought **{mapped}** | {detail}"
        if role_status == "no_link":
            msg += " | ⚠️ not linked to Discord"
        await log_tebex(msg)







def now_ts() -> int:
    return int(time.time())
async def run_timeout(interaction: discord.Interaction, label: str, coro, seconds: float):
    """Run a coroutine with a hard timeout.

    UX rule: do not leave the user stuck on a deferred/placeholder message.
    """
    try:
        return await asyncio.wait_for(coro, timeout=seconds)
    except asyncio.TimeoutError:
        with contextlib.suppress(Exception):
            await finalize_ephemeral(interaction, f"⏱️ {label} timed out. Try again.")
        return None
    except Exception as e:
        print(f"[Orbis] {label} failed: {type(e).__name__}: {e!r}")
        with contextlib.suppress(Exception):
            await finalize_ephemeral(interaction, f"⚠️ {label} failed. Check bot logs.")
        return None


# ============================================================
# Database
# ============================================================

DB: aiosqlite.Connection | None = None
HTTP: httpx.AsyncClient | None = None

# aiosqlite version compatibility helpers
# (some distros don't ship execute_fetchone/execute_fetchall on Connection)
async def db_fetchone(sql: str, params: tuple[Any, ...] = ()) -> aiosqlite.Row | None:
    assert DB is not None
    cur = await DB.execute(sql, params)
    try:
        return await cur.fetchone()
    finally:
        with contextlib.suppress(Exception):
            await cur.close()

async def db_fetchall(sql: str, params: tuple[Any, ...] = ()) -> list[aiosqlite.Row]:
    assert DB is not None
    cur = await DB.execute(sql, params)
    try:
        rows = await cur.fetchall()
        return list(rows) if rows else []
    finally:
        with contextlib.suppress(Exception):
            await cur.close()

async def db_init() -> None:
    global DB
    db_dir = os.path.dirname(DB_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    DB = await aiosqlite.connect(DB_PATH)
    DB.row_factory = aiosqlite.Row

    await DB.executescript("""
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    PRAGMA busy_timeout=5000;

    CREATE TABLE IF NOT EXISTS access (
        uuid TEXT PRIMARY KEY,
        ign TEXT,
        discord_id INTEGER,
        linked INTEGER DEFAULT 0,
        survival_access INTEGER DEFAULT 0,
        created_at TEXT,
        updated_at TEXT
    );



    CREATE TABLE IF NOT EXISTS server_policies (
        server TEXT PRIMARY KEY,
        requires_link INTEGER NOT NULL DEFAULT 0,
        requires_access INTEGER NOT NULL DEFAULT 0,
        grant_on_link INTEGER NOT NULL DEFAULT 0,
        maintenance INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS server_access (
        uuid TEXT NOT NULL,
        server TEXT NOT NULL,
        access INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (uuid, server)
    );

    CREATE TABLE IF NOT EXISTS server_heartbeats (
        server TEXT PRIMARY KEY,
        last_seen INTEGER NOT NULL,
        last_ip TEXT,
        meta TEXT
    );

    CREATE TABLE IF NOT EXISTS config_desired (
        agent_type TEXT NOT NULL,
        server TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        server_name TEXT NOT NULL,
        endpoints_json TEXT NOT NULL,
        poll_seconds INTEGER NOT NULL DEFAULT 30,
        poll_jitter_seconds INTEGER NOT NULL DEFAULT 3,
        expires_in_seconds INTEGER NOT NULL DEFAULT 3600,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (agent_type, server)
    );

    CREATE TABLE IF NOT EXISTS config_applied_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        agent_type TEXT NOT NULL,
        server TEXT NOT NULL,
        node_id TEXT NOT NULL,
        config_version INTEGER NOT NULL,
        config_hash TEXT NOT NULL,
        key_id TEXT,
        reported_at INTEGER NOT NULL,
        details_json TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_cfg_reports_lookup
        ON config_applied_reports(agent_type, server, node_id, reported_at DESC);

    CREATE TABLE IF NOT EXISTS link_codes (
        uuid TEXT PRIMARY KEY,
        ign TEXT,
        code TEXT UNIQUE,
        created_at TEXT,
        expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS mc_cache (
        key TEXT PRIMARY KEY,
        name TEXT,
        uuid TEXT,
        source TEXT,
        updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT,
        actor_discord_id INTEGER,
        action TEXT,
        details TEXT,
        ok INTEGER,
        error TEXT
    );

    CREATE TABLE IF NOT EXISTS nonces (
        nonce TEXT PRIMARY KEY,
        expires_at INTEGER
    );


    CREATE TABLE IF NOT EXISTS discord_role_flags (
        discord_id INTEGER PRIMARY KEY,
        is_maint_allowed INTEGER NOT NULL DEFAULT 0,
        roles_json TEXT,
        updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS maintenance_whitelist (
        server TEXT NOT NULL,
        uuid TEXT NOT NULL,
        ign TEXT,
        last_enqueued_at INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (server, uuid)
    );

    CREATE INDEX IF NOT EXISTS idx_role_flags_allowed
        ON discord_role_flags(is_maint_allowed);

    CREATE INDEX IF NOT EXISTS idx_maint_whitelist_server
        ON maintenance_whitelist(server, last_enqueued_at);

    CREATE TABLE IF NOT EXISTS actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        server TEXT NOT NULL,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        created_by INTEGER,
        status TEXT NOT NULL DEFAULT 'pending',
        leased_by TEXT,
        lease_until INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        result_text TEXT
    );

    CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        channel_id INTEGER UNIQUE,
        opener_discord_id INTEGER,
        status TEXT NOT NULL,
        created_at INTEGER,
        closed_at INTEGER,
        close_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS ticket_departments (
        key TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        category_id INTEGER,
        support_role_id INTEGER,
        log_channel_id INTEGER,
        is_enabled INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_panels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        channel_id INTEGER NOT NULL,
        message_id INTEGER UNIQUE,
        title TEXT,
        description TEXT,
        created_by INTEGER,
        created_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active'
    );


    CREATE TABLE IF NOT EXISTS giveaways (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id INTEGER UNIQUE,
        channel_id INTEGER,
        guild_id INTEGER,
        prize TEXT,
        winners INTEGER,
        ends_at INTEGER,
        created_by INTEGER,
        status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS giveaway_entries (
        giveaway_id INTEGER,
        discord_id INTEGER,
        PRIMARY KEY (giveaway_id, discord_id)
    );


    CREATE TABLE IF NOT EXISTS tebex_events (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        received_at INTEGER NOT NULL,
        processed_at INTEGER,
        status TEXT NOT NULL,
        summary TEXT,
        raw_json TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_tebex_events_received_at
        ON tebex_events(received_at);

    CREATE TABLE IF NOT EXISTS tebex_fulfillments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL,
        product_id INTEGER,
        product_name TEXT,
        ign TEXT,
        uuid TEXT,
        discord_id INTEGER,
        status TEXT NOT NULL,
        detail TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tebex_fulfill_event
        ON tebex_fulfillments(event_id);

    CREATE TABLE IF NOT EXISTS auth_sessions (
        username TEXT NOT NULL,
        ip_address TEXT NOT NULL,
        approved_at TEXT NOT NULL,
        challenge_id TEXT,
        PRIMARY KEY (username, ip_address)
    );

    CREATE TABLE IF NOT EXISTS auth_challenges (
        username TEXT PRIMARY KEY,
        challenge_id TEXT NOT NULL,
        ip_address TEXT,
        discord_id INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS premium_claims (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        premium_uuid TEXT NOT NULL,
        old_discord_id TEXT,
        claimed_at TEXT NOT NULL,
        status TEXT DEFAULT 'pending'
    );

    """)

    # ----------------------------
    # Minimal schema migrations
    # ----------------------------

    # server_policies schema upgrades (safe to run each boot)
    try:
        cols = await db_fetchall("PRAGMA table_info(server_policies)")
        scolnames = {c["name"] for c in cols}
        if "requires_link" not in scolnames:
            await DB.execute("ALTER TABLE server_policies ADD COLUMN requires_link INTEGER NOT NULL DEFAULT 0")
            await DB.commit()
        if "requires_access" not in scolnames:
            await DB.execute("ALTER TABLE server_policies ADD COLUMN requires_access INTEGER NOT NULL DEFAULT 0")
            await DB.commit()
        if "grant_on_link" not in scolnames:
            await DB.execute("ALTER TABLE server_policies ADD COLUMN grant_on_link INTEGER NOT NULL DEFAULT 0")
            await DB.commit()
        if "maintenance" not in scolnames:
            await DB.execute("ALTER TABLE server_policies ADD COLUMN maintenance INTEGER NOT NULL DEFAULT 0")
            await DB.commit()
        if "updated_at" not in scolnames:
            await DB.execute("ALTER TABLE server_policies ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0")
            await DB.commit()
    except sqlite3.OperationalError:
        # If the server_policies table doesn't exist yet, ignore.
        pass

    # Older dev DBs may have an 'actions' table without the 'server' column.
    # We add it in-place so index creation and new queue semantics work.
    try:
        cols = await db_fetchall("PRAGMA table_info(actions);")
        has_server = any((r["name"] == "server") for r in cols)
        if not has_server:
            await DB.execute("ALTER TABLE actions ADD COLUMN server TEXT NOT NULL DEFAULT 'proxy'")
            await DB.commit()
    except sqlite3.OperationalError:
        # If the actions table doesn't exist yet, ignore.
        pass

    # Ensure indexes exist (safe even if already created)
    with contextlib.suppress(Exception):
        await DB.execute("CREATE INDEX IF NOT EXISTS idx_actions_server_status ON actions(server, status, lease_until, id)")
        await DB.execute("CREATE INDEX IF NOT EXISTS idx_server_access_server ON server_access(server, uuid)")
        await DB.commit()

    await DB.commit()

    # Lightweight schema migration (safe to run each boot)
    cols = await db_fetchall("PRAGMA table_info(actions)")
    colnames = {c["name"] for c in cols}
    if "result_text" not in colnames:
        await DB.execute("ALTER TABLE actions ADD COLUMN result_text TEXT")
        await DB.commit()

    # Tickets schema upgrades (safe to run each boot)
    cols = await db_fetchall("PRAGMA table_info(tickets)")
    colnames = {c["name"] for c in cols}
    if "dept_key" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN dept_key TEXT")
        await DB.commit()
    if "panel_id" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN panel_id INTEGER")
        await DB.commit()
    if "closer_discord_id" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN closer_discord_id INTEGER")
        await DB.commit()
    if "transcript_path" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN transcript_path TEXT")
        await DB.commit()

    # Assignment + inactivity tracking
    if "assigned_to_discord_id" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN assigned_to_discord_id INTEGER")
        await DB.commit()
    if "assigned_at" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN assigned_at INTEGER")
        await DB.commit()
    if "last_activity_at" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN last_activity_at INTEGER")
        await DB.commit()
    if "reminded_at" not in colnames:
        await DB.execute("ALTER TABLE tickets ADD COLUMN reminded_at INTEGER")
        await DB.commit()

    # Giveaways schema upgrades (constraints + reroll state)
    cols = await db_fetchall("PRAGMA table_info(giveaways)")
    gcols = {c["name"] for c in cols}
    if "required_role_id" not in gcols:
        await DB.execute("ALTER TABLE giveaways ADD COLUMN required_role_id INTEGER")
        await DB.commit()
    if "blocked_role_id" not in gcols:
        await DB.execute("ALTER TABLE giveaways ADD COLUMN blocked_role_id INTEGER")
        await DB.commit()
    if "min_account_age_days" not in gcols:
        await DB.execute("ALTER TABLE giveaways ADD COLUMN min_account_age_days INTEGER NOT NULL DEFAULT 0")
        await DB.commit()
    if "last_winners_json" not in gcols:
        await DB.execute("ALTER TABLE giveaways ADD COLUMN last_winners_json TEXT")
        await DB.commit()

    # Useful indexes (best-effort)
    with contextlib.suppress(Exception):
        await DB.execute("CREATE INDEX IF NOT EXISTS idx_tickets_opener_status ON tickets(opener_discord_id, status)")
        await DB.execute("CREATE INDEX IF NOT EXISTS idx_tickets_dept_status ON tickets(dept_key, status)")
        await DB.commit()
    with contextlib.suppress(Exception):
        await DB.execute("CREATE INDEX IF NOT EXISTS idx_tickets_status_activity ON tickets(status, last_activity_at)")
        await DB.execute("CREATE INDEX IF NOT EXISTS idx_giveaways_status_ends ON giveaways(status, ends_at)")
        await DB.commit()

    # Phase 6A: identity_key column on access table (safe to run each boot)
    try:
        acols = await db_fetchall("PRAGMA table_info(access)")
        acolnames = {c["name"] for c in acols}
        if "identity_key" not in acolnames:
            await DB.execute("ALTER TABLE access ADD COLUMN identity_key TEXT")
            await DB.commit()
    except sqlite3.OperationalError:
        pass
    with contextlib.suppress(Exception):
        await DB.execute("CREATE INDEX IF NOT EXISTS idx_access_identity_key ON access(identity_key)")
        await DB.commit()

    # auth_sessions: add expires_at if not present (TTL enforcement migration)
    try:
        auth_sessions_cols = await db_fetchall("PRAGMA table_info(auth_sessions)")
        auth_sessions_col_names = {c["name"] for c in auth_sessions_cols}
        if "expires_at" not in auth_sessions_col_names:
            await DB.execute("ALTER TABLE auth_sessions ADD COLUMN expires_at TEXT")
            await DB.commit()
    except Exception as _e:
        print(f"[Orbis] auth_sessions migration warning: {_e!r}")

    await refresh_ticket_dept_cache()
    await refresh_ticket_panel_cache()
    reload_social_configs()

    await ensure_default_policies()



AUDIT_Q: asyncio.Queue[tuple[str, int | None, str, str, int, str | None]] = asyncio.Queue(maxsize=5000)

# ============================================================
# Social/Rewards schema
# ============================================================

async def db_init_social() -> None:
    """Create social + rewards tables. Safe to call on every startup."""
    assert DB is not None
    await DB.executescript("""
    CREATE TABLE IF NOT EXISTS presence (
        uuid TEXT PRIMARY KEY,
        ign TEXT,
        server TEXT,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_presence_server ON presence(server, updated_at);

    CREATE TABLE IF NOT EXISTS friends (
        uuid TEXT NOT NULL,
        friend_uuid TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (uuid, friend_uuid)
    );
    CREATE INDEX IF NOT EXISTS idx_friends_uuid ON friends(uuid);

    CREATE TABLE IF NOT EXISTS friend_requests (
        from_uuid TEXT NOT NULL,
        to_uuid TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (from_uuid, to_uuid)
    );
    CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_uuid, created_at);

    CREATE TABLE IF NOT EXISTS friend_blocks (
        uuid TEXT NOT NULL,
        blocked_uuid TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (uuid, blocked_uuid)
    );

    CREATE TABLE IF NOT EXISTS parties (
        party_id TEXT PRIMARY KEY,
        leader_uuid TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS party_members (
        party_id TEXT NOT NULL,
        uuid TEXT NOT NULL,
        role TEXT NOT NULL,
        joined_at INTEGER NOT NULL,
        PRIMARY KEY (party_id, uuid)
    );
    CREATE INDEX IF NOT EXISTS idx_party_members_uuid ON party_members(uuid);

    CREATE TABLE IF NOT EXISTS party_invites (
        party_id TEXT NOT NULL,
        inviter_uuid TEXT NOT NULL,
        invitee_uuid TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (party_id, invitee_uuid)
    );
    CREATE INDEX IF NOT EXISTS idx_party_invites_invitee ON party_invites(invitee_uuid, created_at);

    CREATE TABLE IF NOT EXISTS reward_claims (
        uuid TEXT NOT NULL,
        reward_id TEXT NOT NULL,
        key TEXT NOT NULL,
        claimed_at INTEGER NOT NULL,
        PRIMARY KEY (uuid, reward_id, key)
    );

    CREATE TABLE IF NOT EXISTS reward_pending (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT NOT NULL,
        server TEXT NOT NULL,
        reward_id TEXT NOT NULL,
        payload_json TEXT,
        created_at INTEGER NOT NULL,
        delivered_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_reward_pending_uuid_server ON reward_pending(uuid, server, delivered_at, created_at);
    """)
    await DB.commit()

async def migrate_identity_keys() -> None:
    """
    Phase 6B: Back-fill identity_key for existing access rows where it is NULL.
    Uses name_lower strategy (matches offline_identity_strategy = 'name_lower').
    Safe to run multiple times (idempotent).
    """
    assert DB is not None
    rows = await db_fetchall("SELECT uuid, ign FROM access WHERE identity_key IS NULL AND ign IS NOT NULL AND ign != ''")
    if not rows:
        return
    now = utcnow().isoformat()
    for row in rows:
        ign = (row["ign"] or "").strip()
        if not ign:
            continue
        ik = ign.lower()
        with contextlib.suppress(Exception):
            await DB.execute(
                "UPDATE access SET identity_key=?, updated_at=? WHERE uuid=? AND identity_key IS NULL",
                (ik, now, row["uuid"]),
            )
    await DB.commit()
    print(f"[Orbis] migrate_identity_keys: back-filled {len(rows)} row(s)")

async def audit(actor_id: int | None, action: str, details: dict[str, Any], ok: bool, error: str | None = None) -> None:
    """Enqueue an audit row for batched DB writes."""
    ts = utcnow().isoformat()
    payload = json.dumps(details, ensure_ascii=False)
    row = (ts, actor_id, action, payload, 1 if ok else 0, error)
    try:
        AUDIT_Q.put_nowait(row)
    except asyncio.QueueFull:
        # Drop rather than stalling the control plane.
        pass

async def audit_worker() -> None:
    """Background task: batch audit inserts + commit."""
    assert DB is not None
    while True:
        row = await AUDIT_Q.get()
        batch = [row]
        try:
            while len(batch) < 100:
                batch.append(AUDIT_Q.get_nowait())
        except asyncio.QueueEmpty:
            pass

        await DB.executemany(
            "INSERT INTO audit_log (ts, actor_discord_id, action, details, ok, error) VALUES (?,?,?,?,?,?)",
            batch,
        )
        await DB.commit()




def normalize_server(s: str) -> str:
    s = (s or "").strip().lower()
    s = re.sub(r"[^a-z0-9_\-]", "", s)
    return s[:32]

async def ensure_default_policies() -> None:
    """Seed baseline server policies and bootstrap legacy Survival access."""
    assert DB is not None
    now = now_ts()

    # Survival: must be linked + entitled; linking grants entitlement.
    await DB.execute(
        "INSERT OR IGNORE INTO server_policies (server, requires_link, requires_access, grant_on_link, updated_at) VALUES (?,?,?,?,?)",
        ("survival", 1, 1, 1, now),
    )

    # Proxy: not gated (control plane only).
    await DB.execute(
        "INSERT OR IGNORE INTO server_policies (server, requires_link, requires_access, grant_on_link, updated_at) VALUES (?,?,?,?,?)",
        ("proxy", 0, 0, 0, now),
    )

    # Bootstrap entitlement table from legacy access.survival_access
    await DB.execute(
        "INSERT OR IGNORE INTO server_access (uuid, server, access, updated_at) "
        "SELECT uuid, 'survival', 1, ? FROM access WHERE survival_access=1",
        (now,),
    )
    await DB.commit()
# ============================================================
# Safety: rate limiting (per keyId)
# ============================================================

class _TokenBucket:
    __slots__ = ("rate", "burst", "tokens", "last")

    def __init__(self, rate: float, burst: float):
        self.rate = float(max(0.001, rate))
        self.burst = float(max(1.0, burst))
        self.tokens = self.burst
        self.last = now_ts()

    def allow(self, cost: float = 1.0) -> bool:
        now = now_ts()
        dt = max(0, now - self.last)
        self.last = now
        self.tokens = min(self.burst, self.tokens + dt * self.rate)
        if self.tokens >= cost:
            self.tokens -= cost
            return True
        return False

_RATE_LOCK = asyncio.Lock()
_RATE_BUCKETS: dict[str, _TokenBucket] = {}

def _rl_key(key_id: str, bucket: str) -> str:
    return f"{key_id}:{bucket}"

async def rate_limit_allow(key_id: str, bucket: str, *, rate: float, burst: float, cost: float = 1.0) -> bool:
    k = _rl_key(key_id, bucket)
    async with _RATE_LOCK:
        b = _RATE_BUCKETS.get(k)
        if b is None or b.rate != float(rate) or b.burst != float(burst):
            b = _TokenBucket(rate, burst)
            _RATE_BUCKETS[k] = b
        return b.allow(cost)

async def enforce_rate_limits(request: Request) -> None:
    # Identify caller
    key_id = getattr(request.state, "orbis_key_id", "legacy")
    path = request.url.path or "/"
    client_ip = request.client.host if request.client else "unknown"

    # Default bucket
    rate, burst, bucket = 10.0, 30.0, "default"

    if path.startswith("/access/") or path.startswith("/access/survival/") or path.startswith("/access/check"):
        bucket = "access"
        if key_id.startswith("proxy"):
            rate, burst = 10.0, 30.0
        else:
            rate, burst = 3.0, 10.0

    elif path.startswith("/linkcode/status/"):
        bucket = "linkstatus"
        # Global cap per keyId (proxy may legitimately poll for many users at once)
        if key_id.startswith("proxy"):
            rate, burst = 60.0, 200.0
        else:
            rate, burst = 10.0, 30.0

        # Per-uuid cap (prevents a single user from spamming)
        m = re.search(r"/linkcode/status/([0-9a-fA-F\-]{32,36})", path)
        if m:
            u = normalize_uuid(m.group(1))
            if u:
                per_bucket = f"linkstatus:{u}"
                ok = await rate_limit_allow(key_id, per_bucket, rate=0.5, burst=3.0)  # 1 per 2s
                if not ok:
                    raise HTTPException(429, "Rate limited (link status)")

    elif path.startswith("/linkcode/create"):
        bucket = "linkcreate"
        rate, burst = 2.0, 6.0

    elif path.startswith("/api/auth/resolve"):
        # Edge Case 17 – Auth Cache Poisoning via Username Cycling:
        # Apply a per-IP rate limit so a single attacker cannot flood unique cracked
        # usernames through the resolve endpoint to evict legitimate cache entries.
        bucket = "auth_resolve"
        rate, burst = 5.0, 20.0
        per_ip_bucket = f"auth_resolve:ip:{client_ip}"
        ok_ip = await rate_limit_allow(key_id, per_ip_bucket, rate=2.0, burst=10.0)
        if not ok_ip:
            raise HTTPException(429, "Rate limited (auth resolve per-IP)")

    elif path.startswith("/api/auth/challenge"):
        # Edge Case 17 – also rate-limit challenge creation per caller key and per IP
        # to prevent challenge flooding (Edge Case 3 from the security analysis).
        bucket = "auth_challenge"
        rate, burst = 3.0, 10.0
        per_ip_bucket = f"auth_challenge:ip:{client_ip}"
        ok_ip = await rate_limit_allow(key_id, per_ip_bucket, rate=1.0, burst=5.0)
        if not ok_ip:
            raise HTTPException(429, "Rate limited (auth challenge per-IP)")

    elif path.startswith("/actions/poll/"):
        bucket = "actionpoll"
        rate, burst = 0.6, 3.0

    elif path.startswith("/actions/ack"):
        bucket = "actionack"
        rate, burst = 20.0, 60.0

    elif path.startswith("/player/session"):
        bucket = "session"
        rate, burst = 5.0, 20.0

    elif path.startswith("/social/"):
        bucket = "social"
        rate, burst = 5.0, 15.0

    elif path.startswith("/storefront/"):
        bucket = "storefront"
        rate, burst = 5.0, 15.0

    ok = await rate_limit_allow(key_id, bucket, rate=rate, burst=burst)
    if not ok:
        raise HTTPException(429, "Rate limited")

# ============================================================
# Security: signature + anti-replay
# ============================================================



# In-memory nonce cache (DB writes per request do not scale). Reset on restart is acceptable with a tight skew window.
# DB write buffering for nonces (reduces commit pressure). Best-effort persistence.
_NONCE_DB_QUEUE: "asyncio.Queue[tuple[str, int]]" = asyncio.Queue(maxsize=50000)

async def nonce_db_writer() -> None:
    """Flush nonce persistence writes in batches to reduce SQLite commit overhead."""
    if DB is None:
        return
    while True:
        batch: list[tuple[str, int]] = []
        try:
            item = await _NONCE_DB_QUEUE.get()
            batch.append(item)
            for _ in range(499):
                try:
                    batch.append(_NONCE_DB_QUEUE.get_nowait())
                except Exception:
                    break
            with contextlib.suppress(Exception):
                await DB.executemany("INSERT OR REPLACE INTO nonces(nonce, expires_at) VALUES (?,?)", batch)
                await DB.commit()
        except asyncio.CancelledError:
            return
        except Exception:
            await asyncio.sleep(0.2)
        finally:
            with contextlib.suppress(Exception):
                for _ in range(len(batch)):
                    _NONCE_DB_QUEUE.task_done()

_NONCE_CACHE: dict[str, int] = {}
_NONCE_LOCK = asyncio.Lock()
_LAST_NONCE_DB_PRUNE = 0

async def _prune_nonces() -> None:
    """Best-effort pruning for anti-replay state (memory + DB)."""
    global _LAST_NONCE_DB_PRUNE
    now = now_ts()

    # Memory cache prune
    async with _NONCE_LOCK:
        for n, exp in list(_NONCE_CACHE.items()):
            if exp < now:
                _NONCE_CACHE.pop(n, None)

        # Hard cap (defensive): prevent unbounded memory growth.
        if len(_NONCE_CACHE) > 20000:
            for n in list(_NONCE_CACHE.keys())[:5000]:
                _NONCE_CACHE.pop(n, None)

    # DB prune (rate-limited)
    if DB is None:
        return
    if now - _LAST_NONCE_DB_PRUNE < 300:
        return
    _LAST_NONCE_DB_PRUNE = now
    with contextlib.suppress(Exception):
        await DB.execute("DELETE FROM nonces WHERE expires_at < ?", (now,))
        await DB.commit()

async def prune_expired_auth_sessions() -> None:
    """Remove expired IP session cache rows to prevent unbounded growth."""
    while True:
        await asyncio.sleep(3600)  # run every 60 minutes
        if DB is None:
            continue
        try:
            now_iso = utcnow().isoformat()
            # Prune rows that have an expires_at set and it has passed
            await DB.execute(
                "DELETE FROM auth_sessions WHERE expires_at IS NOT NULL AND expires_at < ?",
                (now_iso,),
            )
            # Also prune rows older than TTL that predate the expires_at column (legacy rows)
            legacy_cutoff = (utcnow() - timedelta(hours=IP_SESSION_CACHE_TTL_HOURS)).isoformat()
            await DB.execute(
                "DELETE FROM auth_sessions WHERE expires_at IS NULL AND approved_at < ?",
                (legacy_cutoff,),
            )
            await DB.commit()
        except Exception as e:
            logging.warning("[Orbis] prune_expired_auth_sessions error: %r", e)


async def revalidate_cracked_accounts() -> None:
    """Periodic task: re-check cracked DB entries against Mojang API every 24h.

    If a previously-cracked username now resolves as premium, log a warning
    so staff can trigger the premium name-claim migration workflow.
    """
    while True:
        await asyncio.sleep(86400)  # 24 hours
        if DB is None:
            continue
        try:
            rows = await db_fetchall(
                "SELECT uuid, ign FROM access WHERE ign IS NOT NULL AND ign != '' "
                "AND linked=1 AND uuid LIKE '________-____-3___-____-____________'"
            )
            flagged = 0
            for row in rows:
                ign = row["ign"]
                if not ign:
                    continue
                try:
                    _name, mojang_uuid, source = await mc_lookup_name(ign)
                except Exception:
                    continue
                if mojang_uuid and source in ("mojang",):
                    db_uuid = (row["uuid"] or "").replace("-", "")
                    mojang_clean = mojang_uuid.replace("-", "")
                    if db_uuid != mojang_clean:
                        flagged += 1
                        logging.warning(
                            "[Orbis] cracked-to-premium revalidation: ign=%s db_uuid=%s now premium_uuid=%s — migration needed",
                            ign, row["uuid"], mojang_uuid,
                        )
                # Throttle to avoid hitting Mojang rate limits
                await asyncio.sleep(1.5)
            if flagged:
                logging.info("[Orbis] cracked-to-premium revalidation complete: %d account(s) flagged for migration", flagged)
        except Exception as e:
            logging.warning("[Orbis] revalidate_cracked_accounts error: %r", e)

async def _nonce_seen(nonce: str) -> bool:
    """Return True if nonce was already used (replay).

    Strategy:
      - Memory is authoritative for replay detection (fast, no DB contention).
      - DB persistence is best-effort (useful across restarts, but not required for correctness in a single-process deployment).

    Modes:
      - NONCE_DB_MODE=off       -> memory only (fastest)
      - NONCE_DB_MODE=buffered  -> memory + queued DB writes (default)
      - NONCE_DB_MODE=full      -> strict DB-claim per request (slowest, strictest across restarts)
    """
    global _LAST_NONCE_DB_PRUNE
    if not nonce or len(nonce) > 128:
        return True

    now = now_ts()
    exp = now + NONCE_TTL_SECONDS

    # Memory authoritative check
    async with _NONCE_LOCK:
        old = _NONCE_CACHE.get(nonce)
        if old and old >= now:
            return True
        _NONCE_CACHE[nonce] = exp

        # Hard cap (defensive): prevent unbounded memory growth.
        if len(_NONCE_CACHE) > 20000:
            for n in list(_NONCE_CACHE.keys())[:5000]:
                _NONCE_CACHE.pop(n, None)

    if DB is None:
        return False

    mode = (NONCE_DB_MODE or "buffered").lower()

    # Periodic prune
    if now - _LAST_NONCE_DB_PRUNE >= 300:
        _LAST_NONCE_DB_PRUNE = now
        with contextlib.suppress(Exception):
            await DB.execute("DELETE FROM nonces WHERE expires_at < ?", (now,))
            await DB.commit()

    if mode == "off":
        return False

    if mode == "full":
        try:
            cur = await DB.execute(
                """INSERT INTO nonces(nonce, expires_at) VALUES (?, ?)
                   ON CONFLICT(nonce) DO UPDATE SET expires_at=excluded.expires_at
                   WHERE nonces.expires_at < ?""",
                (nonce, exp, now),
            )
            await DB.commit()
            if cur.rowcount == 0:
                return True
        except Exception:
            return True
        return False

    # Buffered: enqueue write and return (memory already prevents replay in-process).
    try:
        _NONCE_DB_QUEUE.put_nowait((nonce, exp))
    except Exception:
        pass

    return False


def _canonical_path(request: Request) -> str:
    path = request.url.path
    if request.url.query:
        path = f"{path}?{request.url.query}"
    return path

async def verify_sig_v2(request: Request, body: bytes) -> None:
    """
    Signature v2 (anti-replay).

    Required headers:
      - X-Orbis-Ts (unix seconds)
      - X-Orbis-Nonce (unique per request)
      - X-Orbis-Sig (HMAC-SHA256 hex)
      - X-Orbis-KeyId (recommended; required if REQUIRE_KEY_ID=true)

    Canonical string:
      ts.nonce.METHOD.pathAndQuery.sha256(bodyBytes)
    """
    key_id = (request.headers.get("X-Orbis-KeyId") or "").strip()
    if REQUIRE_KEY_ID and not key_id:
        raise HTTPException(401, "Missing X-Orbis-KeyId")

    # Select secret + policy from keyring (fallback to legacy shared secret if allowed).
    secret = API_SHARED_SECRET
    scopes: set[str] = {"*"}  # legacy = full access
    allowed_servers: set[str] = set()
    if key_id:
        k = KEYRING.get(key_id)
        if not isinstance(k, dict):
            raise HTTPException(401, "Unknown X-Orbis-KeyId")
        s = str(k.get("secret") or "").strip()
        if not s:
            raise HTTPException(401, "KeyId missing secret")
        secret = s
        sc = k.get("scopes")
        if isinstance(sc, list) and sc:
            scopes = {str(x) for x in sc if str(x).strip()}
        sv = k.get("servers")
        if isinstance(sv, list) and sv:
            allowed_servers = {normalize_server(str(x)) for x in sv if normalize_server(str(x))}
    # Persist auth context on the request for downstream scope checks.
    request.state.orbis_key_id = key_id or "legacy"
    request.state.orbis_scopes = scopes
    request.state.orbis_allowed_servers = allowed_servers

    ts_s = request.headers.get("X-Orbis-Ts")
    nonce = request.headers.get("X-Orbis-Nonce")
    sig = request.headers.get("X-Orbis-Sig")
    if not ts_s or not nonce or not sig:
        raise HTTPException(401, "Missing signature headers")

    try:
        ts = int(ts_s)
    except Exception:
        raise HTTPException(401, "Invalid X-Orbis-Ts")

    now = now_ts()
    if abs(now - ts) > SIG_MAX_SKEW_SECONDS:
        raise HTTPException(401, "Request timestamp skew too large")

    if await _nonce_seen(nonce):
        raise HTTPException(401, "Replay detected (nonce already used)")

    body_hash = sha256_hex(body or b"")
    canon = f"{ts}.{nonce}.{request.method.upper()}.{_canonical_path(request)}.{body_hash}"
    expected = hmac_hex(secret, canon)
    if not secrets.compare_digest(expected, sig.lower()):
        raise HTTPException(401, "Bad signature")


def _scope_allows(scopes: set[str], needed: str) -> bool:
    if "*" in scopes:
        return True
    if needed in scopes:
        return True
    # prefix wildcards: "access:*"
    prefix = needed.split(":", 1)[0] + ":*"
    return prefix in scopes


def require_scope(request: Request, needed: str) -> None:
    scopes = getattr(request.state, "orbis_scopes", {"*"})
    if not isinstance(scopes, set):
        scopes = set(scopes) if scopes else {"*"}
    if not _scope_allows(scopes, needed):
        raise HTTPException(403, f"Insufficient scope ({needed})")



def require_server_binding(request: Request, server: str) -> None:
    allowed = getattr(request.state, "orbis_allowed_servers", set())
    if not isinstance(allowed, set):
        allowed = set(allowed) if allowed else set()
    if allowed:
        s = normalize_server(server)
        if not s or s not in allowed:
            raise HTTPException(403, "Key not allowed for this server")


async def require_auth(request: Request, body: bytes, *, scope: str | None = None, server: str | None = None) -> None:
    # Signature v2 is preferred.
    if request.headers.get("X-Orbis-Ts"):
        await verify_sig_v2(request, body)
    else:
        await verify_sig_legacy(request, body)

    if scope:
        require_scope(request, scope)
    if server:
        require_server_binding(request, server)

async def verify_sig_legacy(request: Request, body: bytes) -> None:
    if not ALLOW_LEGACY_SIG:
        raise HTTPException(401, "Legacy signatures disabled")

    # Legacy signatures have no KeyId/scopes. Treat as full access (or disable via ALLOW_LEGACY_SIG).
    request.state.orbis_key_id = "legacy"
    request.state.orbis_scopes = {"*"}
    request.state.orbis_allowed_servers = set()

    sig = request.headers.get("X-Orbis-Sig")
    if not sig:
        raise HTTPException(401, "Missing signature header")

    candidate = None
    m = re.search(r"/([0-9a-fA-F\-]{32,36})$", request.url.path)
    if m:
        candidate = normalize_uuid(m.group(1))

    if candidate is None and body:
        with contextlib.suppress(Exception):
            j = json.loads(body.decode("utf-8"))
            if isinstance(j, dict) and "uuid" in j:
                candidate = normalize_uuid(str(j["uuid"]))

    if not candidate or not is_uuid(candidate):
        raise HTTPException(401, "Legacy signature requires a UUID")

    expected = hmac_hex(API_SHARED_SECRET, candidate)
    if not secrets.compare_digest(expected, sig.lower()):
        raise HTTPException(401, "Bad legacy signature")


# ============================================================
# Minecraft lookup (Mojang) + caching
# ============================================================

async def _mc_cache_put(name: str, uuid: str, source: str) -> None:
    assert DB is not None
    ts = utcnow().isoformat()
    await DB.execute(
        "INSERT OR REPLACE INTO mc_cache (key, name, uuid, source, updated_at) VALUES (?,?,?,?,?)",
        (f"name:{name.lower()}", name, uuid, source, ts),
    )
    await DB.execute(
        "INSERT OR REPLACE INTO mc_cache (key, name, uuid, source, updated_at) VALUES (?,?,?,?,?)",
        (f"uuid:{uuid}", name, uuid, source, ts),
    )
    await DB.commit()

async def mc_lookup_name(name: str) -> tuple[str | None, str | None, str]:
    """
    Public username -> UUID lookup with caching.

    Source values:
      - cache, mojang, not_found, timeout, error, http_<code>
    """
    assert DB is not None
    name_l = name.strip()
    if not name_l:
        return None, None, "invalid"

    key = f"name:{name_l.lower()}"
    row = await db_fetchone("SELECT name, uuid, source FROM mc_cache WHERE key=?", (key,))
    if row:
        return row["name"], row["uuid"], row["source"] or "cache"

    # Mojang public API (no auth required)
    url = f"https://api.mojang.com/users/profiles/minecraft/{name_l}"
    try:
        assert HTTP is not None
        r = await HTTP.get(url)
        if r.status_code == 200:
            data = r.json()
            uuid_raw = data.get("id")
            nm = data.get("name") or name_l
            uuid = normalize_uuid(uuid_raw) if uuid_raw else None
            if uuid:
                await _mc_cache_put(nm, uuid, "mojang")
                return nm, uuid, "mojang"
            return None, None, "error"
        if r.status_code in (204, 404):
            return None, None, "not_found"
        return None, None, f"http_{r.status_code}"
    except httpx.TimeoutException:
        return None, None, "timeout"
    except Exception:
        return None, None, "error"

async def mc_lookup_uuid(uuid: str) -> tuple[str | None, str | None, str]:
    """
    Public UUID -> username lookup with caching.

    Source values:
      - cache, mojang, not_found, timeout, error, http_<code>
    """
    assert DB is not None
    uuid_n = normalize_uuid(uuid)
    if not is_uuid(uuid_n):
        return None, None, "invalid"

    key = f"uuid:{uuid_n}"
    row = await db_fetchone("SELECT name, uuid, source FROM mc_cache WHERE key=?", (key,))
    if row:
        return row["name"], row["uuid"], row["source"] or "cache"

    url = f"https://sessionserver.mojang.com/session/minecraft/profile/{uuid_n.replace('-', '')}"
    try:
        assert HTTP is not None
        r = await HTTP.get(url)
        if r.status_code == 200:
            data = r.json()
            nm = data.get("name")
            uuid_raw = data.get("id")
            uuid2 = normalize_uuid(uuid_raw) if uuid_raw else uuid_n
            if nm:
                await _mc_cache_put(nm, uuid2, "mojang")
                return nm, uuid2, "mojang"
            return None, None, "error"
        if r.status_code in (204, 404):
            return None, None, "not_found"
        return None, None, f"http_{r.status_code}"
    except httpx.TimeoutException:
        return None, None, "timeout"
    except Exception:
        return None, None, "error"


# ============================================================
# Access / linking
# ============================================================


async def get_policy(server: str) -> dict[str, bool]:
    """Return policy flags for a server. Missing rows default to open access."""
    assert DB is not None
    s = normalize_server(server)
    if not s:
        return {"requires_link": False, "requires_access": False, "grant_on_link": False, "maintenance": False}

    row = await db_fetchone(
        "SELECT requires_link, requires_access, grant_on_link, maintenance FROM server_policies WHERE server=?",
        (s,),
    )
    if not row:
        return {"requires_link": False, "requires_access": False, "grant_on_link": False, "maintenance": False}

    return {
        "requires_link": bool(row["requires_link"] == 1),
        "requires_access": bool(row["requires_access"] == 1),
        "grant_on_link": bool(row["grant_on_link"] == 1),
        "maintenance": bool((row["maintenance"] if "maintenance" in row.keys() else 0) == 1),
    }

async def set_policy(server: str, requires_link: bool, requires_access: bool, grant_on_link: bool, maintenance: bool = False) -> None:
    """Upsert a server policy."""
    assert DB is not None
    s = normalize_server(server)
    if not s:
        raise ValueError("server is required")

    now = now_ts()
    await DB.execute(
    "INSERT INTO server_policies (server, requires_link, requires_access, grant_on_link, maintenance, updated_at) "
    "VALUES (?,?,?,?,?,?) "
    "ON CONFLICT(server) DO UPDATE SET "
    "requires_link=excluded.requires_link, "
    "requires_access=excluded.requires_access, "
    "grant_on_link=excluded.grant_on_link, "
    "maintenance=excluded.maintenance, "
    "updated_at=excluded.updated_at",
    (s, 1 if requires_link else 0, 1 if requires_access else 0, 1 if grant_on_link else 0, 1 if maintenance else 0, now),
)
    await DB.commit()



async def set_maintenance(
    server: str,
    maintenance: bool,
    *,
    actor_discord_id: int | None,
    actor_uuid: str | None = None,
    reason: str | None = None,
    source: str = "discord",
) -> dict[str, bool]:
    """
    Toggle maintenance for a server WITHOUT changing other gate flags.

    Side effects (best-effort):
      - optional Paper hardening via whitelist (agent WHITELIST_SYNC preferred; command fallback)
      - optional auto-whitelist of maintenance-authorized linked users
      - audit log entry
    """
    s = normalize_server(server)
    if not s:
        raise ValueError("server is required")

    prev = await get_policy(s)
    prev_maint = bool(prev.get("maintenance"))

    # No-op: still return current state.
    if bool(maintenance) == prev_maint:
        return prev

    await set_policy(
        s,
        bool(prev.get("requires_link")),
        bool(prev.get("requires_access")),
        bool(prev.get("grant_on_link")),
        bool(maintenance),
    )

    # Audit (actor_uuid stored in details for in-game toggles)
    await audit(
        actor_discord_id,
        "maintenance_set",
        {
            "server": s,
            "maintenance": bool(maintenance),
            "prev": prev_maint,
            "source": source,
            "actor_uuid": normalize_uuid(actor_uuid) if actor_uuid else None,
            "reason": truncate(str(reason), 500) if reason else None,
        },
        True,
    )

    # Optional: when toggling maintenance, also harden Paper backends via agent (whitelist on/off + allowlist sync).
    if MAINTENANCE_WHITELIST_MODE and s not in ("proxy",):
        with contextlib.suppress(Exception):
            if maintenance:
                allow = await _maintenance_allowed_uuids() if ADMIN_AUTO_WHITELIST else []
                await enqueue_whitelist_sync(
                    s,
                    enabled=True,
                    add=allow,
                    exact=MAINTENANCE_WHITELIST_EXACT,
                    created_by=actor_discord_id,
                )
            else:
                await enqueue_whitelist_sync(s, enabled=False, add=[], exact=False, created_by=actor_discord_id)

    return await get_policy(s)

async def maintenance_apply_mode(
    server: str,
    mode: str,
    *,
    actor_discord_id: int | None,
    actor_uuid: str | None = None,
    reason: str | None = None,
    source: str = "api",
) -> dict[str, bool]:
    """
    Apply a maintenance mode string: status|on|off|toggle.
    Returns the resulting policy dict.
    """
    s = normalize_server(server)
    if not s:
        raise ValueError("server is required")
    m = (mode or "status").strip().lower()
    pol = await get_policy(s)
    cur = bool(pol.get("maintenance"))

    if m in ("status", "get", "show"):
        return pol
    if m in ("toggle", "flip"):
        return await set_maintenance(s, (not cur), actor_discord_id=actor_discord_id, actor_uuid=actor_uuid, reason=reason, source=source)
    if m in ("on", "enable", "true", "1", "yes"):
        return await set_maintenance(s, True, actor_discord_id=actor_discord_id, actor_uuid=actor_uuid, reason=reason, source=source)
    if m in ("off", "disable", "false", "0", "no"):
        return await set_maintenance(s, False, actor_discord_id=actor_discord_id, actor_uuid=actor_uuid, reason=reason, source=source)

    raise ValueError("invalid mode")


async def is_linked(uuid: str) -> bool:
    assert DB is not None
    u = normalize_uuid(uuid)
    row = await db_fetchone("SELECT linked FROM access WHERE uuid=?", (u,))
    return bool(row and row["linked"] == 1)

async def has_server_access(uuid: str, server: str) -> bool:
    """Entitlement check (not including requires_link)."""
    assert DB is not None
    u = normalize_uuid(uuid)
    s = normalize_server(server)
    if not s:
        return False

    row = await db_fetchone(
        "SELECT access FROM server_access WHERE uuid=? AND server=?",
        (u, s),
    )
    if row is not None:
        return bool(row["access"] == 1)

    # Lazy bootstrap for legacy survival_access.
    if s == "survival":
        legacy = await db_fetchone("SELECT survival_access FROM access WHERE uuid=?", (u,))
        if legacy and legacy["survival_access"] == 1:
            await set_server_access(u, "survival", True)
            return True

    return False

async def set_server_access(uuid: str, server: str, access: bool) -> None:
    """Set entitlement for a user on a server."""
    assert DB is not None
    u = normalize_uuid(uuid)
    s = normalize_server(server)
    if not s:
        raise ValueError("server is required")

    now = now_ts()
    await DB.execute(
        "INSERT INTO server_access (uuid, server, access, updated_at) VALUES (?,?,?,?) "
        "ON CONFLICT(uuid, server) DO UPDATE SET access=excluded.access, updated_at=excluded.updated_at",
        (u, s, 1 if access else 0, now),
    )

    # Keep legacy column in sync for Survival during transition.
    if s == "survival":
        await ensure_access_row(u, ign=None)
        await DB.execute(
            "UPDATE access SET survival_access=?, updated_at=? WHERE uuid=?",
            (1 if access else 0, utcnow().isoformat(), u),
        )

    await DB.commit()

async def server_allowed(uuid: str, server: str) -> bool:
    """Apply server policy to determine gate decision."""
    pol = await get_policy(server)
    if pol["requires_link"] and not await is_linked(uuid):
        return False
    if pol["requires_access"] and not await has_server_access(uuid, server):
        return False
    return True


# ----------------------------
# Discord role flags + maintenance authorization
# ----------------------------
# The API layer should be able to answer maintenance authorization without making
# a Discord REST call on every join attempt. We cache role-derived flags in SQLite
# and refresh opportunistically.
DISCORD_READY = False

async def upsert_discord_role_flags(discord_id: int, is_maint_allowed: bool, role_ids: list[int] | None) -> None:
    assert DB is not None
    now = now_ts()
    roles_json = json.dumps(role_ids or [], ensure_ascii=False)
    await DB.execute(
        "INSERT INTO discord_role_flags (discord_id, is_maint_allowed, roles_json, updated_at) VALUES (?,?,?,?) "
        "ON CONFLICT(discord_id) DO UPDATE SET is_maint_allowed=excluded.is_maint_allowed, roles_json=excluded.roles_json, updated_at=excluded.updated_at",
        (int(discord_id), 1 if is_maint_allowed else 0, roles_json, now),
    )
    await DB.commit()

async def _get_cached_role_flag(discord_id: int) -> tuple[bool | None, int | None]:
    row = await db_fetchone("SELECT is_maint_allowed, updated_at FROM discord_role_flags WHERE discord_id=?", (int(discord_id),))
    if not row:
        return None, None
    return bool(row["is_maint_allowed"] == 1), int(row["updated_at"])

def _member_role_ids(member: discord.Member) -> list[int]:
    out: list[int] = []
    for r in getattr(member, 'roles', []) or []:
        try:
            out.append(int(r.id))
        except Exception:
            pass
    return out

def _roles_allow_maintenance(role_ids: list[int]) -> bool:
    # Owner always allowed, but owner IDs are handled by caller.
    return any((rid in MAINTENANCE_ALLOWED_ROLE_IDS) for rid in role_ids)

async def is_discord_maintenance_allowed(discord_id: int) -> bool:
    # Owners are always allowed.
    if int(discord_id) in OWNER_DISCORD_IDS:
        return True

    cached, updated_at = await _get_cached_role_flag(int(discord_id))
    now = now_ts()

    # Fresh cache: use it.
    if cached is not None and updated_at is not None and (now - updated_at) <= DISCORD_ROLE_CACHE_MAX_AGE_SECONDS:
        return bool(cached)

    # If Discord isn't ready, fall back to last known flag (best-effort).
    if not DISCORD_READY:
        return bool(cached) if cached is not None else False

    # Try to refresh from the guild cache or REST.
    try:
        guild = client.get_guild(GUILD_ID) if client else None
        if not guild:
            return bool(cached) if cached is not None else False

        member = guild.get_member(int(discord_id))
        if member is None:
            with contextlib.suppress(Exception):
                member = await guild.fetch_member(int(discord_id))

        if member is None:
            return bool(cached) if cached is not None else False

        role_ids = _member_role_ids(member)
        allowed = _roles_allow_maintenance(role_ids)
        await upsert_discord_role_flags(int(discord_id), allowed, role_ids)
        return bool(allowed)
    except Exception:
        return bool(cached) if cached is not None else False

async def is_uuid_maintenance_allowed(uuid: str) -> bool:
    # Maintenance allowlist is Discord-driven. Requires the player be linked.
    row = await db_fetchone("SELECT discord_id, linked FROM access WHERE uuid=?", (normalize_uuid(uuid),))
    if not row or int(row.get('linked') or 0) != 1:
        return False
    did = row.get('discord_id')
    if not did:
        return False
    return await is_discord_maintenance_allowed(int(did))

async def _whitelist_throttle_ok(server: str, uuid: str) -> bool:
    # Throttle whitelist commands so role flaps or sync loops don't spam.
    assert DB is not None
    s = normalize_server(server)
    u = normalize_uuid(uuid)
    if not s or not is_uuid(u):
        return False
    row = await db_fetchone("SELECT last_enqueued_at FROM maintenance_whitelist WHERE server=? AND uuid=?", (s, u))
    now = now_ts()
    if row and (now - int(row['last_enqueued_at'] or 0)) < WHITELIST_SYNC_COOLDOWN_SECONDS:
        return False
    await DB.execute(
        "INSERT INTO maintenance_whitelist (server, uuid, ign, last_enqueued_at) VALUES (?,?,NULL,?) "
        "ON CONFLICT(server, uuid) DO UPDATE SET last_enqueued_at=excluded.last_enqueued_at",
        (s, u, now),
    )
    await DB.commit()
    return True

async def enqueue_whitelist_add(server: str, uuid: str, ign: str, created_by: int | None) -> None:
    s = normalize_server(server)
    u = normalize_uuid(uuid)
    name = (ign or '').strip()
    if not s or not is_uuid(u) or not name:
        return
    if not await _whitelist_throttle_ok(s, u):
        return
    cmd = WHITELIST_ADD_CMD_TEMPLATE.format(player=name)
    await enqueue_action(s, 'EXEC', {'command': cmd, 'break_glass': False}, created_by)

async def enqueue_whitelist_remove(server: str, uuid: str, ign: str, created_by: int | None) -> None:
    s = normalize_server(server)
    u = normalize_uuid(uuid)
    name = (ign or '').strip()
    if not s or not is_uuid(u) or not name:
        return
    if not await _whitelist_throttle_ok(s, u):
        return
    cmd = WHITELIST_REMOVE_CMD_TEMPLATE.format(player=name)
    await enqueue_action(s, 'EXEC', {'command': cmd, 'break_glass': False}, created_by)

async def _maintenance_servers() -> list[str]:
    rows = await db_fetchall("SELECT server FROM server_policies WHERE maintenance=1 ORDER BY server")
    out: list[str] = []
    for r in rows:
        s = normalize_server(r['server'])
        if s and s != 'proxy':
            out.append(s)
    return out



def _row_get(r: Any, key: str, default: Any = None) -> Any:
    """Safe key access for sqlite Row or dict."""
    try:
        return r[key]  # type: ignore[index]
    except Exception:
        if isinstance(r, dict):
            return r.get(key, default)
        return default

async def _maintenance_allowed_linked_rows() -> list[dict[str, Any]]:
    """Return linked access rows for Discord users authorized to bypass maintenance."""
    # Owner IDs (if linked)
    owner_rows: list[dict[str, Any]] = []
    if OWNER_DISCORD_IDS:
        qmarks = ",".join(["?"] * len(OWNER_DISCORD_IDS))
        owner_rows = await db_fetchall(
            f"SELECT uuid, ign, discord_id FROM access WHERE linked=1 AND discord_id IN ({qmarks})",
            tuple(int(x) for x in OWNER_DISCORD_IDS),
        )

    # Role-allowed IDs (cached)
    role_rows = await db_fetchall(
        "SELECT a.uuid, a.ign, a.discord_id FROM access a "
        "JOIN discord_role_flags f ON a.discord_id=f.discord_id "
        "WHERE a.linked=1 AND a.discord_id IS NOT NULL AND f.is_maint_allowed=1"
    )

    # Best-effort: if Discord is ready, also scan guild cache to capture role holders not yet cached.
    live_rows: list[dict[str, Any]] = []
    if DISCORD_READY:
        try:
            guild = client.get_guild(GUILD_ID) if client else None
            if guild and (getattr(guild, 'member_count', 0) or 0) <= 5000:
                with contextlib.suppress(Exception):
                    await guild.chunk()
                allowed_ids = set(int(x) for x in OWNER_DISCORD_IDS)
                for mem in list(getattr(guild, 'members', []) or []):
                    try:
                        if any((r.id in MAINTENANCE_ALLOWED_ROLE_IDS) for r in (mem.roles or [])):
                            allowed_ids.add(int(mem.id))
                    except Exception:
                        continue
                if allowed_ids:
                    qmarks = ",".join(["?"] * len(allowed_ids))
                    live_rows = await db_fetchall(
                        f"SELECT uuid, ign, discord_id FROM access WHERE linked=1 AND discord_id IN ({qmarks})",
                        tuple(int(x) for x in allowed_ids),
                    )
                    # Update cache entries (best-effort)
                    for mem in list(getattr(guild, 'members', []) or []):
                        if int(mem.id) in allowed_ids:
                            with contextlib.suppress(Exception):
                                await upsert_discord_role_flags(int(mem.id), True, _member_role_ids(mem))
        except Exception:
            live_rows = []

    # Dedupe by UUID
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for r in list(owner_rows) + list(role_rows) + list(live_rows):
        u = _row_get(r, "uuid")
        if not u:
            continue
        u = normalize_uuid(str(u))
        if not is_uuid(u) or u in seen:
            continue
        seen.add(u)
        out.append({"uuid": u, "ign": (_row_get(r, "ign", "") or "").strip(), "discord_id": _row_get(r, "discord_id")})
    return out

async def _maintenance_allowed_uuids() -> list[str]:
    rows = await _maintenance_allowed_linked_rows()
    return [r["uuid"] for r in rows if is_uuid(_row_get(r, "uuid", "") or "")]

async def enqueue_whitelist_sync(server: str, *, enabled: bool, add: list[str] | None = None, remove: list[str] | None = None,
                                exact: bool = False, created_by: int | None = None) -> None:
    """Use agent WHITELIST_SYNC if supported; otherwise do best-effort command fallback."""
    s = normalize_server(server)
    if not s or s == "proxy":
        return
    add = [x for x in (add or []) if x]
    remove = [x for x in (remove or []) if x]

    if await agent_supports(s, "WHITELIST_SYNC") or await agent_supports(s, "WHITELIST_SET"):
        payload = {"enabled": bool(enabled), "add": add, "remove": remove, "exact": bool(exact)}
        await enqueue_action(s, "WHITELIST_SYNC", payload, created_by)
        return

    # Fallback (older agents): toggle whitelist and try adds/removes by name if provided.
    if MAINTENANCE_WHITELIST_MODE:
        cmd = MAINTENANCE_WHITELIST_ON_CMD if enabled else MAINTENANCE_WHITELIST_OFF_CMD
        await enqueue_action(s, "EXEC", {"command": cmd, "break_glass": False}, created_by)

    # We can't reliably add by UUID via commands. Best-effort: if the access table has IGN for a UUID, use it.
    if enabled and add:
        for u in add[:250]:
            row = await db_fetchone("SELECT ign FROM access WHERE uuid=?", (normalize_uuid(u),))
            ign = (_row_get(row, "ign", "") if row else "") if row else ""
            ign = (ign or "").strip()
            if ign:
                await enqueue_whitelist_add(s, u, ign, created_by)

async def sync_admin_whitelist_for_user(discord_id: int, created_by: int | None = None) -> None:
    """Ensure a single linked maintenance-authorized user can join whitelisted backends."""
    if not (ADMIN_AUTO_WHITELIST and MAINTENANCE_WHITELIST_MODE):
        return
    if not await is_discord_maintenance_allowed(int(discord_id)):
        return

    row = await db_fetchone("SELECT uuid, ign FROM access WHERE discord_id=? AND linked=1", (int(discord_id),))
    if not row:
        return
    uuid = normalize_uuid(_row_get(row, "uuid", "") or "")
    ign = (_row_get(row, "ign", "") or "").strip()

    for s in await _maintenance_servers():
        if await agent_supports(s, "WHITELIST_SYNC"):
            await enqueue_whitelist_sync(s, enabled=True, add=[uuid], exact=False, created_by=created_by)
        elif ign:
            await enqueue_whitelist_add(s, uuid, ign, created_by)

async def sync_admin_whitelist_for_server(server: str, created_by: int | None = None) -> None:
    """Ensure all maintenance-authorized linked users can join a specific backend during maintenance."""
    if not (ADMIN_AUTO_WHITELIST and MAINTENANCE_WHITELIST_MODE):
        return
    s = normalize_server(server)
    if not s or s == "proxy":
        return

    rows = await _maintenance_allowed_linked_rows()
    uuids = [r["uuid"] for r in rows if is_uuid(_row_get(r, "uuid", "") or "")]
    if await agent_supports(s, "WHITELIST_SYNC"):
        await enqueue_whitelist_sync(s, enabled=True, add=uuids, exact=MAINTENANCE_WHITELIST_EXACT, created_by=created_by)
        return

    # Fallback: command-based adds (needs IGN)
    for r in rows:
        uuid = r.get("uuid")
        ign = (_row_get(r, "ign", "") or "").strip()
        if uuid and ign:
            await enqueue_whitelist_add(s, uuid, ign, created_by)

async def ensure_access_row(uuid: str, ign: str | None, identity_key: str | None = None) -> None:
    assert DB is not None
    uuid_n = normalize_uuid(uuid)
    now = utcnow().isoformat()
    ik = identity_key or (ign.lower() if ign else None)
    row = await db_fetchone("SELECT uuid FROM access WHERE uuid=?", (uuid_n,))
    if row:
        if ign:
            await DB.execute("UPDATE access SET ign=?, identity_key=COALESCE(identity_key, ?), updated_at=? WHERE uuid=?", (ign, ik, now, uuid_n))
    else:
        await DB.execute(
            "INSERT INTO access (uuid, ign, discord_id, linked, survival_access, identity_key, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (uuid_n, ign, None, 0, 0, ik, now, now),
        )
    await DB.commit()

class RelinkBlockedError(Exception):
    """Raised when set_linked() detects an attempt to relink a UUID that is already
    associated with a different Discord account without an explicit prior unlink.
    (Edge Case 8 – Discord Relink Hijack guard)
    """
    def __init__(self, existing_discord_id: int) -> None:
        self.existing_discord_id = existing_discord_id
        super().__init__(f"UUID already linked to discord_id={existing_discord_id}; unlink first")


async def set_linked(uuid: str, discord_id: int, ign: str | None, grant_survival: bool = True, identity_key: str | None = None) -> None:
    assert DB is not None
    uuid_n = normalize_uuid(uuid)
    now_iso = utcnow().isoformat()
    ik = identity_key or (ign.lower() if ign else None)

    await ensure_access_row(uuid_n, ign, identity_key=ik)

    # Edge Case 8 – Relink Hijack Guard: reject if this UUID is already linked to
    # a *different* Discord account.  The player must explicitly /unlink first.
    existing = await db_fetchone(
        "SELECT discord_id, linked FROM access WHERE uuid=?",
        (uuid_n,),
    )
    if existing and existing["linked"] == 1 and existing["discord_id"] and int(existing["discord_id"]) != discord_id:
        raise RelinkBlockedError(int(existing["discord_id"]))

    # Edge Case: Discord-ID reuse detection — warn if this Discord account is already
    # linked to a *different* UUID (e.g. a new offline UUID reusing the same Discord).
    reuse_row = await db_fetchone(
        "SELECT uuid, ign FROM access WHERE discord_id=? AND linked=1 AND uuid!=?",
        (discord_id, uuid_n),
    )
    if reuse_row:
        logging.warning(
            "[Orbis] Discord-ID reuse: discord_id=%s already linked to uuid=%s (ign=%s); "
            "new link attempt for uuid=%s (ign=%s). Unlinking previous.",
            discord_id, reuse_row["uuid"], reuse_row["ign"], uuid_n, ign,
        )
        await reset_player(reuse_row["uuid"])

    # Edge Case 10 – IP session cache invalidation on relink: clear cached sessions
    # for this player's IGN so the new Discord owner must pass the 2FA challenge.
    if ign:
        await DB.execute(
            "DELETE FROM auth_sessions WHERE LOWER(username)=?",
            (ign.lower(),),
        )

    # Mark linked first.
    await DB.execute(
        "UPDATE access SET discord_id=?, linked=1, identity_key=COALESCE(identity_key, ?), updated_at=? WHERE uuid=?",
        (discord_id, ik, now_iso, uuid_n),
    )

    # Grant entitlements for servers configured with grant_on_link.
    rows = await db_fetchall("SELECT server FROM server_policies WHERE grant_on_link=1")
    servers = {normalize_server(r["server"]) for r in rows}

    # Back-compat switch.
    if grant_survival:
        servers.add("survival")

    now = now_ts()
    for s in sorted(x for x in servers if x):
        await DB.execute(
            "INSERT INTO server_access (uuid, server, access, updated_at) VALUES (?,?,1,?) "
            "ON CONFLICT(uuid, server) DO UPDATE SET access=1, updated_at=excluded.updated_at",
            (uuid_n, s, now),
        )
        if s == "survival":
            await DB.execute(
                "UPDATE access SET survival_access=1, updated_at=? WHERE uuid=?",
                (now_iso, uuid_n),
            )

    await DB.execute("DELETE FROM link_codes WHERE uuid=?", (uuid_n,))
    await DB.commit()


async def _proxy_revoke_session(username: str) -> None:
    """Notify Velocity to revoke a player's verified session (kick or send to limbo)."""
    try:
        proxy_url = _env("PROXY_WEBHOOK_URL", "")
        if not proxy_url:
            return
        assert HTTP is not None
        payload = {"username": username, "action": "revoke"}
        sig_body = json.dumps(payload).encode()
        ts = str(int(time.time()))
        nonce = secrets.token_hex(16)
        body_hash = sha256_hex(sig_body)
        canon = f"{ts}.{nonce}.POST./proxy/revoke.{body_hash}"
        shared_secret = _env("API_SHARED_SECRET", "")
        sig = hmac_hex(shared_secret, canon)
        headers = {
            "Content-Type": "application/json",
            "X-Orbis-Ts": ts,
            "X-Orbis-Nonce": nonce,
            "X-Orbis-Sig": sig,
        }
        await HTTP.post(f"{proxy_url}/proxy/revoke", content=sig_body, headers=headers, timeout=5.0)
    except Exception as e:
        logging.warning("[Orbis] proxy revoke webhook failed for %s: %s", username, repr(e))


async def reset_player(uuid: str) -> None:
    assert DB is not None
    uuid_n = normalize_uuid(uuid)
    # Look up IGN before clearing the access row so we can purge auth_sessions by username
    ign_row = await db_fetchone("SELECT ign FROM access WHERE uuid=?", (uuid_n,))
    ign = (ign_row["ign"] or "").strip().lower() if ign_row else ""

    await DB.execute("DELETE FROM link_codes WHERE uuid=?", (uuid_n,))
    await DB.execute("DELETE FROM server_access WHERE uuid=?", (uuid_n,))
    await DB.execute(
        "UPDATE access SET discord_id=NULL, linked=0, survival_access=0, identity_key=NULL, updated_at=? WHERE uuid=?",
        (utcnow().isoformat(), uuid_n),
    )
    # Purge IP session cache so a newly-linked Discord account always faces the 2FA challenge
    if ign:
        await DB.execute("DELETE FROM auth_sessions WHERE LOWER(username)=?", (ign,))
        # Cancel any pending 2FA challenges for this player
        await DB.execute(
            "UPDATE auth_challenges SET status='cancelled' WHERE LOWER(username)=? AND status='pending'",
            (ign,),
        )
    await DB.commit()

    # Notify Velocity to revoke any live session for this player
    if ign:
        await _proxy_revoke_session(ign)

async def survival_access(uuid: str) -> bool:
    """Gate decision for Survival (policy-aware)."""
    return await server_allowed(uuid, "survival")

async def linked_status(uuid: str) -> dict[str, Any]:
    assert DB is not None
    uuid_n = normalize_uuid(uuid)
    row = await db_fetchone("SELECT linked, survival_access, discord_id, ign FROM access WHERE uuid=?", (uuid_n,))
    if not row:
        return {"uuid": uuid_n, "linked": False, "survival_access": False}

    entitled = bool(row["survival_access"] == 1)  # legacy entitlement
    allowed = await server_allowed(uuid_n, "survival")

    pol = await get_policy('survival')

    return {
        "uuid": uuid_n,
        "linked": bool(row["linked"] == 1),
        # Back-compat for Velocity: treat survival_access as the gate decision.
        "survival_access": allowed,
        "maintenance": bool(pol.get('maintenance')) if pol else False,
        "survival_entitled": entitled,
        "discord_id": row["discord_id"],
        "ign": row["ign"],
    }

async def create_link_code(uuid: str, ign: str | None) -> str:
    assert DB is not None
    uuid_n = normalize_uuid(uuid)
    await ensure_access_row(uuid_n, ign)

    # Edge Case 9 – Link Code Race: if this UUID is already linked, do not issue a
    # new code.  The player must /unlink before relinking.
    already_linked = await db_fetchone(
        "SELECT linked FROM access WHERE uuid=? AND linked=1",
        (uuid_n,),
    )
    if already_linked:
        raise RelinkBlockedError(0)

    # Edge Case 9 – Race mitigation: always invalidate any existing code for this
    # UUID before issuing a new one, so only one valid code ever exists per player.
    await DB.execute("DELETE FROM link_codes WHERE uuid=?", (uuid_n,))

    code = short_code(6)
    now = utcnow()
    created_at = now.isoformat()
    expires_at = (now + timedelta(minutes=10)).isoformat()
    await DB.execute(
        "INSERT OR REPLACE INTO link_codes (uuid, ign, code, created_at, expires_at) VALUES (?,?,?,?,?)",
        (uuid_n, ign, code, created_at, expires_at),
    )
    await DB.commit()
    return code

async def consume_link_code(code: str) -> tuple[str, str | None] | None:
    assert DB is not None
    code_u = code.strip().upper()
    row = await db_fetchone("SELECT uuid, ign, expires_at FROM link_codes WHERE code=?", (code_u,))
    if not row:
        return None
    exp = datetime.fromisoformat(row["expires_at"])
    if exp < utcnow():
        await DB.execute("DELETE FROM link_codes WHERE code=?", (code_u,))
        await DB.commit()
        return None
    # Edge Case 9 – Race mitigation: delete the code on consume so it cannot be
    # replayed concurrently by two Discord users hitting /link at the same moment.
    await DB.execute("DELETE FROM link_codes WHERE code=?", (code_u,))
    await DB.commit()
    return row["uuid"], row["ign"]


def normalize_agent_type(agent_type: str) -> str:
    a = (agent_type or "").strip().lower()
    if a in ("paper", "paper-agent", "orbis-paper-agent"):
        return "paper"
    if a in ("velocity", "velocity-link", "orbis-velocity-link", "proxy"):
        return "velocity"
    return a


def canonical_config_bytes(doc: dict[str, Any]) -> bytes:
    return json.dumps(doc, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sign_config_manifest(unsigned_doc: dict[str, Any]) -> str:
    return hmac_hex(CONFIG_SIGNING_SECRET, sha256_hex(canonical_config_bytes(unsigned_doc)))


async def get_desired_config(agent_type: str, server: str) -> dict[str, Any]:
    assert DB is not None
    a = normalize_agent_type(agent_type)
    s = normalize_server(server)
    row = await db_fetchone(
        "SELECT version, server_name, endpoints_json, poll_seconds, poll_jitter_seconds, expires_in_seconds FROM config_desired WHERE agent_type=? AND server=?",
        (a, s),
    )
    now = now_ts()
    if row:
        with contextlib.suppress(Exception):
            endpoints = json.loads(row["endpoints_json"] or "{}")
            if not isinstance(endpoints, dict):
                endpoints = {}
        if 'endpoints' not in locals():
            endpoints = {}
        return {
            "version": int(row["version"] or 1),
            "server_name": str(row["server_name"] or s),
            "endpoints": endpoints,
            "poll_seconds": clamp_int(int(row["poll_seconds"] or 30), CONFIG_POLL_MIN_SECONDS, CONFIG_POLL_MAX_SECONDS),
            "poll_jitter_seconds": max(0, int(row["poll_jitter_seconds"] or 3)),
            "expires_in_seconds": max(60, int(row["expires_in_seconds"] or CONFIG_EXPIRES_IN_SECONDS)),
            "updated_at": now,
        }

    defaults = {
        "paper": {
            "actionsPoll": "/actions/poll/{server}?limit={limit}",
            "actionsAck": "/actions/ack",
            "heartbeat": "/agent/heartbeat",
            "reportApplied": "/config/report-applied",
        },
        "velocity": {
            "accessCheck": "/access/survival/{uuid}",
            "linkCreate": "/linkcode/create",
            "linkStatus": "/linkcode/status/{uuid}",
            "actionsPoll": "/actions/poll/{server}?limit={limit}",
            "actionsAck": "/actions/ack",
            "reportApplied": "/config/report-applied",
        },
    }
    endpoints = defaults.get(a, {})
    return {
        "version": 1,
        "server_name": s,
        "endpoints": endpoints,
        "poll_seconds": 30,
        "poll_jitter_seconds": 3,
        "expires_in_seconds": CONFIG_EXPIRES_IN_SECONDS,
        "updated_at": now,
    }


def clamp_int(v: int, lo: int, hi: int) -> int:
    return max(lo, min(hi, v))


async def is_server_config_fresh(server: str, agent_type: str = "paper") -> bool:
    assert DB is not None
    s = normalize_server(server)
    a = normalize_agent_type(agent_type)
    desired = await get_desired_config(a, s)
    row = await db_fetchone(
        "SELECT config_version, reported_at FROM config_applied_reports WHERE agent_type=? AND server=? ORDER BY reported_at DESC LIMIT 1",
        (a, s),
    )
    if not row:
        return False
    reported_at = int(row["reported_at"] or 0)
    if now_ts() - reported_at > max(120, int(desired.get("expires_in_seconds", CONFIG_EXPIRES_IN_SECONDS))):
        return False
    return int(row["config_version"] or 0) == int(desired.get("version", 0))


def should_block_action_for_stale_config(typ: str, payload: dict[str, Any]) -> bool:
    t = (typ or "").strip().upper()
    if t in ("BAN", "UNBAN", "WHITELIST_SYNC", "WHITELIST_SET"):
        return True
    scope = str((payload or {}).get("scope") or "").strip().lower()
    if scope and scope in SENSITIVE_ACTION_SCOPES:
        return True
    if bool((payload or {}).get("sensitive", False)):
        return True
    cmd = str((payload or {}).get("command") or "").strip().lower()
    return any(k in cmd for k in ("whitelist", "ban ", "pardon", "lp user", "permission"))


# ============================================================
# Action queue
# ============================================================

async def enqueue_action(server: str, typ: str, payload: dict[str, Any], created_by: int | None) -> int:
    assert DB is not None
    s = normalize_server(server)
    if should_block_action_for_stale_config(typ, payload):
        if not (await is_server_config_fresh(s, "paper")):
            raise HTTPException(409, f"Config hash mismatch/stale for sensitive action on {s}")
    await DB.execute(
        "INSERT INTO actions (server, type, payload_json, created_at, created_by, status) VALUES (?,?,?,?,?, 'pending')",
        (s, typ, json.dumps(payload, ensure_ascii=False), now_ts(), created_by),
    )
    await DB.commit()
    row = await db_fetchone("SELECT last_insert_rowid() AS id")
    return int(row["id"])

async def lease_actions(server: str, leased_by: str, limit: int) -> list[dict[str, Any]]:
    assert DB is not None
    now = now_ts()
    lease_until = now + ACTION_LEASE_SECONDS

    rows = await db_fetchall(
        """
        SELECT id, type, payload_json
        FROM actions
        WHERE server=?
          AND (
            status='pending'
            OR (status='leased' AND lease_until IS NOT NULL AND lease_until < ?)
          )
        ORDER BY id ASC
        LIMIT ?
        """,
        (server, now, limit),
    )
    ids = [int(r["id"]) for r in rows]
    if not ids:
        return []

    qmarks = ",".join(["?"] * len(ids))
    await DB.execute(
        f"""
        UPDATE actions
        SET status='leased',
            leased_by=?,
            lease_until=?,
            attempts=attempts+1
        WHERE id IN ({qmarks})
        """,
        (leased_by, lease_until, *ids),
    )
    await DB.commit()

    out = []
    for r in rows:
        payload = json.loads(r["payload_json"])
        trace_id = payload.get("trace_id") if isinstance(payload, dict) else None
        out.append({
            "id": int(r["id"]),
            "type": r["type"],
            "payload": payload,
            "trace_id": trace_id,
        })
    return out

async def ack_action(action_id: int, ok: bool, error: str | None, result: str | None) -> None:
    assert DB is not None
    status = "done" if ok else "failed"
    await DB.execute(
        "UPDATE actions SET status=?, lease_until=NULL, last_error=?, result_text=? WHERE id=?",
        (status, error, result, action_id),
    )
    await DB.commit()


async def get_action_row(action_id: int) -> dict[str, Any] | None:
    """Fetch an action row (for QoL status reporting)."""
    assert DB is not None
    row = await db_fetchone(
        "SELECT id, server, type, status, attempts, last_error, result_text FROM actions WHERE id=?",
        (action_id,),
    )
    if not row:
        return None
    return {
        "id": int(row["id"]),
        "server": row["server"],
        "type": row["type"],
        "status": row["status"],
        "attempts": int(row["attempts"] or 0),
        "last_error": row["last_error"],
        "result_text": row["result_text"],
        "result": row["result_text"],
    }

async def wait_action_terminal(action_id: int, timeout_seconds: float = 4.0) -> dict[str, Any] | None:
    """
    Wait briefly for an action to reach a terminal state (done/failed).
    This is only used for low-frequency admin QoL, so polling is fine.
    """
    deadline = time.monotonic() + max(0.1, timeout_seconds)
    while time.monotonic() < deadline:
        row = await get_action_row(action_id)
        if row and row["status"] in ("done", "failed"):
            return row
        await asyncio.sleep(0.25)
    return await get_action_row(action_id)



# ============================================================
# Discord perms
# ============================================================

def is_owner(user_id: int) -> bool:
    return user_id in OWNER_DISCORD_IDS

def has_role(member: discord.Member, role_id: int) -> bool:
    return any(r.id == role_id for r in member.roles)

def is_admin(member: discord.Member) -> bool:
    if member.guild_permissions.administrator:
        return True
    return has_role(member, ADMIN_ROLE_ID) or is_owner(member.id)

def is_helper(member: discord.Member) -> bool:
    # Helper tier includes admins and owners
    if is_admin(member):
        return True
    return has_role(member, SUPPORT_ROLE_ID)


def perm_tier(member: discord.Member) -> str:
    if is_owner(member.id):
        return "owner"
    if is_admin(member):
        return "admin"
    if is_helper(member):
        return "helper"
    return "member"

def require_guild(interaction: discord.Interaction) -> None:
    if not interaction.guild or interaction.guild.id != GUILD_ID:
        raise app_commands.CheckFailure("Wrong guild")


async def log_to_channel(
    channel_id: int,
    text: str | None = None,
    *,
    embed: discord.Embed | None = None,
    file: discord.File | None = None,
    timeout_seconds: float = 3.0,
) -> None:
    """Best-effort staff logging. Never block user interactions."""
    if channel_id == 0:
        return
    if not text and not embed and not file:
        return

    async def _send() -> None:
        ch = client.get_channel(channel_id)
        if ch is None:
            ch = await client.fetch_channel(channel_id)

        if isinstance(ch, (discord.TextChannel, discord.Thread)):
            await ch.send(content=text or None, embed=embed, file=file)

    try:
        await asyncio.wait_for(_send(), timeout=timeout_seconds)
    except Exception:
        # Swallow all errors: logging must never break command flows.
        return


async def defer_ephemeral(interaction: discord.Interaction) -> None:
    try:
        if not interaction.response.is_done():
            await interaction.response.defer(ephemeral=True, thinking=True)
    except Exception:
        # Never crash on a defer failure; the global error handler will catch later.
        pass



async def followup_ephemeral(interaction: discord.Interaction, *args, **kwargs):
    """Send an ephemeral followup message (always hidden)."""
    kwargs.setdefault("ephemeral", True)
    await interaction.followup.send(*args, **kwargs)

async def respond_ephemeral(interaction: discord.Interaction, *args, **kwargs):
    """Send an ephemeral response (or followup if already responded)."""
    kwargs.setdefault("ephemeral", True)
    if interaction.response.is_done():
        await interaction.followup.send(*args, **kwargs)
    else:
        await interaction.response.send_message(*args, **kwargs)

async def finalize_ephemeral(interaction: discord.Interaction, text: str) -> None:
    """Prefer editing the original ephemeral message; fallback to followup."""
    try:
        if interaction.response.is_done():
            # Works for both deferred and responded interactions
            await interaction.edit_original_response(content=text)
        else:
            await interaction.response.send_message(text, ephemeral=True)
        return
    except Exception:
        pass
    with contextlib.suppress(Exception):
        await interaction.followup.send(text, ephemeral=True)

async def ack_working(interaction: discord.Interaction, text: str = "Working…") -> None:
    """Ack an interaction fast.

    Primary attempt: ephemeral message (fast feedback, avoids some client timeouts).
    Fallback: defer (guarantees the interaction is acknowledged).
    """
    if interaction.response.is_done():
        return

    # 1) Fast-path: lightweight ephemeral message
    try:
        await asyncio.wait_for(interaction.response.send_message(text, ephemeral=True), timeout=1.8)
        return
    except Exception:
        pass

    # 2) Fallback: defer (still hidden)
    with contextlib.suppress(Exception):
        if not interaction.response.is_done():
            await interaction.response.defer(ephemeral=True, thinking=True)


def _corr_id() -> str:
    # short correlation id for logs + user-facing errors
    return secrets.token_hex(3)

async def run_safe(interaction: discord.Interaction, label: str, coro, seconds: float = 20.0):
    """Run an awaited coroutine with a timeout and crash-safe UX.

    - never leaves the interaction stuck in a 'thinking' state
    - returns result or None
    """
    cid = _corr_id()
    try:
        return await asyncio.wait_for(coro, timeout=seconds)
    except asyncio.TimeoutError:
        with contextlib.suppress(Exception):
            await finalize_ephemeral(interaction, f"⏱️ {label} timed out. ({cid})")
        print(f"[Orbis] {label} timeout cid={cid}")
        return None
    except Exception as e:
        print(f"[Orbis] {label} failed cid={cid}: {type(e).__name__}: {e!r}")
        traceback.print_exc()
        with contextlib.suppress(Exception):
            await finalize_ephemeral(interaction, f"⚠️ {label} failed. ({cid})")
        return None



# ============================================================
# Discord bot setup
# ============================================================

intents = discord.Intents.default()
intents.members = True

client = discord.Client(intents=intents)
tree = app_commands.CommandTree(client)

@tree.error
async def on_app_command_error(interaction: discord.Interaction, error: app_commands.AppCommandError):
    """Global app command error handler.

    Goal: never leave interactions stuck 'thinking'.
    """
    e = getattr(error, "original", error)
    msg = "⚠️ Command failed. Check bot logs."

    if isinstance(e, app_commands.CheckFailure):
        msg = ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"])
    elif isinstance(e, app_commands.CommandOnCooldown):
        msg = f"Cooldown: try again in {e.retry_after:.1f}s."

    print(f"[Orbis] app command error: {type(e).__name__}: {e!r}")

    # Prefer editing the deferred/original ephemeral response when possible.
    try:
        if interaction.response.is_done():
            with contextlib.suppress(Exception):
                await interaction.edit_original_response(content=msg)
                return
            with contextlib.suppress(Exception):
                await interaction.followup.send(msg, ephemeral=True)
                return
        else:
            await interaction.response.send_message(msg, ephemeral=True)
            return
    except Exception:
        pass



orbis = app_commands.Group(name="orbis", description="Orbis admin & Minecraft control")
ticket = app_commands.Group(name="ticket", description="Ticket system")
giveaway = app_commands.Group(name="giveaway", description="Giveaways")
mc = app_commands.Group(name="mc", description="Minecraft lookup utilities")
debug = app_commands.Group(name="debug", description="Diagnostics and status")
macro = app_commands.Group(name="macro", description="Safe macro actions")
maintenance = app_commands.Group(name="maintenance", description="Maintenance mode controls")
premium = app_commands.Group(name="premium", description="Premium name takeover utilities")

orbis.add_command(macro)

tree.add_command(orbis)
tree.add_command(maintenance)
tree.add_command(ticket)
tree.add_command(giveaway)
tree.add_command(mc)
tree.add_command(debug)
tree.add_command(premium)


@client.event
async def on_ready():
    global DISCORD_READY
    DISCORD_READY = True
    guild = discord.Object(id=GUILD_ID)
    # Ensure global groups (e.g. /orbis, /ticket) appear immediately in this dev guild.
    tree.copy_global_to(guild=guild)
    synced = await tree.sync(guild=guild)
    print(f"[Orbis] Logged in as {client.user} | synced {len(synced)} commands to guild {GUILD_ID}")
    await restore_persistent_views_once()


@client.event
async def on_message(message: discord.Message):
    # Best-effort activity tracking for ticket autoclose.
    if message.author.bot:
        return
    if not message.guild or message.guild.id != GUILD_ID:
        return
    if not isinstance(message.channel, discord.TextChannel):
        return
    try:
        assert DB is not None
        row = await db_fetchone("SELECT id FROM tickets WHERE channel_id=? AND status='open'", (message.channel.id,))
        if row:
            await _touch_ticket_activity(message.channel.id)
    except Exception:
        pass






@client.event
async def on_member_update(before: discord.Member, after: discord.Member):
    # Track role-derived maintenance authorization and (optionally) auto-sync Paper whitelists.
    if not after.guild or after.guild.id != GUILD_ID:
        return
    try:
        before_allowed = (before.id in OWNER_DISCORD_IDS) or any((r.id in MAINTENANCE_ALLOWED_ROLE_IDS) for r in (before.roles or []))
        after_role_ids = _member_role_ids(after)
        after_allowed = (after.id in OWNER_DISCORD_IDS) or _roles_allow_maintenance(after_role_ids)

        # Persist cache
        await upsert_discord_role_flags(after.id, after_allowed, after_role_ids)

        if not (ADMIN_AUTO_WHITELIST and MAINTENANCE_WHITELIST_MODE):
            return

        if after_allowed and not before_allowed:
            # Newly authorized: ensure whitelisted on any servers currently in maintenance.
            await sync_admin_whitelist_for_user(after.id, created_by=None)
        elif (not after_allowed) and before_allowed and ADMIN_AUTO_WHITELIST_REMOVE_ON_LOSS:
            # Lost authorization: best-effort removal.
            row = await db_fetchone("SELECT uuid, ign FROM access WHERE discord_id=? AND linked=1", (after.id,))
            if row and row.get('ign'):
                uuid = row['uuid']
                ign = row['ign']
                for s in await _maintenance_servers():
                    await enqueue_whitelist_remove(s, uuid, ign, created_by=None)
    except Exception:
        pass


# ============================================================
# Discord: Help (ephemeral, channel-agnostic)
# ============================================================

@tree.command(name="help", description="Show Orbis commands (based on your permissions)", guild=discord.Object(id=GUILD_ID))
async def help_cmd(interaction: discord.Interaction):
    """Role-aware help (always ephemeral)."""
    require_guild(interaction)
    member = interaction.user if isinstance(interaction.user, discord.Member) else None
    tier = perm_tier(member) if member else "member"

    lines: list[str] = []
    lines.append("Private replies (ephemeral). Use commands in any channel.")
    lines.append("")
    lines.append("**Members**")
    lines.append("• `/link <CODE>`  verify your Minecraft account (code from in-game `/link`)")
    lines.append("• `/unlink`  remove your link")
    lines.append("• `/mc lookup <name|uuid>`  Mojang lookup")
    lines.append("• `/ticket open <message>`  contact staff (or use the ticket panel)")

    if tier in ("helper", "admin", "owner"):
        lines.append("")
        lines.append("**Helpers**")
        lines.append("• `/status`  server heartbeat")
        lines.append("• `/orbis send <player> <server>`  send player to a server")
        lines.append("• `/orbis kick <player> <reason>`  kick player (proxy)")
        lines.append("• `/ticket close <reason>`  close a ticket")

    if tier in ("admin", "owner"):
        lines.append("")
        lines.append("**Admins**")
        lines.append("• `/orbis macro ...`  safe server macros (use `/debug macros` to list)")
        lines.append("• `/orbis reset <name|uuid>`  unlink + revoke access")
        lines.append("• `/orbis access_grant <uuid> <server>`  grant server access")
        lines.append("• `/orbis access_revoke <uuid> <server>`  revoke server access")
        lines.append("• `/orbis policy_get|policy_set|policy_list`  per-server gate policy")
        lines.append("• `/giveaway start|end`  manage giveaways")
        lines.append("• `/debug recent_actions`  view queued actions")

    if tier == "owner":
        lines.append("")
        lines.append("**Owner**")
        lines.append("• `/orbis exec <server> <command>`  break-glass console (owner-only)")

    lines.append("")
    lines.append("Tip: most staff actions are queued. Use `/orbis action_status <id>` for results.")

    await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis Help**", lines))

# ============================================================
# Discord: Linking
# ============================================================

@tree.command(name="link", description="Link your Discord account using the in-game /link code", guild=discord.Object(id=GUILD_ID))
@app_commands.describe(code="The code you received in-game from /link")
async def link_cmd(interaction: discord.Interaction, code: str):
    require_guild(interaction)
    await defer_ephemeral(interaction)

    res = await run_timeout(interaction, "Link consume", consume_link_code(code), 3.0)
    if res is None:
        return
    if not res:
        await followup_ephemeral(
            interaction,
            ui_md_card(
                f"{UI_ICONS['link']} **Link**",
                [f"**error:** {ui_code('invalid or expired code')}", f"**hint:** run {ui_code('/link')} in-game again"],
            ),
        )
        return

    uuid, ign = res
    try:
        await set_linked(uuid=uuid, discord_id=interaction.user.id, ign=ign, grant_survival=True)
    except RelinkBlockedError:
        # Edge Case 8: UUID already linked to a different Discord account
        await followup_ephemeral(
            interaction,
            ui_md_card(
                f"{UI_ICONS['link']} **Link**",
                [
                    f"**error:** {ui_code('account already linked to another Discord user')}",
                    "The Minecraft account is already linked to a different Discord account.",
                    "The original owner must use `/unlink` before you can link this account.",
                ],
            ),
        )
        return
    await audit(interaction.user.id, "link", {"uuid": uuid, "ign": ign}, True)

    # Log (public)
    desc = f"User: <@{interaction.user.id}>\nMC: {ui_code(ign or 'unknown')}\nUUID: {ui_code(uuid)}"
    embed = ui_embed("link", f"{UI_ICONS['link']} Link", desc)
    await log_to_channel(LINK_LOG_CHANNEL_ID, embed=embed)

    # Optional linked role
    if LINKED_ROLE_ID and isinstance(interaction.user, discord.Member):
        with contextlib.suppress(Exception):
            role = interaction.guild.get_role(LINKED_ROLE_ID)
            if role:
                await interaction.user.add_roles(role, reason="Linked Minecraft account")

    # Cache role-derived maintenance authorization for this user (best-effort)
    if isinstance(interaction.user, discord.Member):
        with contextlib.suppress(Exception):
            role_ids = _member_role_ids(interaction.user)
            allowed = (interaction.user.id in OWNER_DISCORD_IDS) or _roles_allow_maintenance(role_ids)
            await upsert_discord_role_flags(interaction.user.id, allowed, role_ids)

    # If maintenance hardening is enabled, ensure authorized users are whitelisted
    if ADMIN_AUTO_WHITELIST and MAINTENANCE_WHITELIST_MODE:
        with contextlib.suppress(Exception):
            if await is_discord_maintenance_allowed(interaction.user.id):
                await sync_admin_whitelist_for_user(interaction.user.id, created_by=interaction.user.id)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['link']} **Link**",
            [f"**status:** {ui_code('linked')}", f"**mc:** {ui_code(ign or 'unknown')}", f"**uuid:** {ui_code(uuid)}", f"**access:** {ui_code('survival granted')}"],
        ),
    )

@tree.command(name="unlink", description="Unlink your Discord account (removes Survival access)", guild=discord.Object(id=GUILD_ID))
async def unlink_cmd(interaction: discord.Interaction):
    require_guild(interaction)

    assert DB is not None
    row = await db_fetchone("SELECT uuid, ign FROM access WHERE discord_id=?", (interaction.user.id,))
    if not row:
        await interaction.response.send_message(
            ui_md_card(f"{UI_ICONS['link']} **Unlink**", [f"**error:** {ui_code('no linked account')}"]),
            ephemeral=True,
        )
        return

    uuid = row["uuid"]
    ign = _row_get(row, "ign", "") or "unknown"

    # Confirmation step: show what will be affected before proceeding
    confirm_view = _UnlinkConfirmView(interaction.user.id, uuid, ign)
    embed = discord.Embed(
        title="⚠️ Confirm Unlink",
        description=(
            f"You are about to unlink **{ign}** (`{uuid}`).\n\n"
            "This will **revoke** your Survival access and any active sessions.\n"
            "You will need to re-link to regain access.\n\n"
            "Are you sure?"
        ),
        color=discord.Color.orange(),
    )
    await interaction.response.send_message(embed=embed, view=confirm_view, ephemeral=True)


class _UnlinkConfirmView(discord.ui.View):
    """Confirmation view for the /unlink command."""

    def __init__(self, discord_user_id: int, uuid: str, ign: str):
        super().__init__(timeout=60)
        self.discord_user_id = discord_user_id
        self.uuid = uuid
        self.ign = ign

    @discord.ui.button(label="✅ Confirm Unlink", style=discord.ButtonStyle.red)
    async def confirm(self, interaction: discord.Interaction, button: discord.ui.Button):
        if interaction.user.id != self.discord_user_id:
            await interaction.response.send_message("⚠ This is not your unlink request.", ephemeral=True)
            return

        await reset_player(self.uuid)
        await audit(interaction.user.id, "unlink", {"uuid": self.uuid}, True)

        desc = f"User: <@{interaction.user.id}>\nMC: {ui_code(self.ign)}\nUUID: {ui_code(self.uuid)}"
        embed = ui_embed("link", f"🔌 Unlink", desc)
        await log_to_channel(LINK_LOG_CHANNEL_ID, embed=embed)

        await interaction.response.edit_message(
            embed=discord.Embed(
                title=f"{UI_ICONS['link']} Unlink",
                description="\n".join([
                    f"**status:** {ui_code('unlinked')}",
                    f"**mc:** {ui_code(self.ign)}",
                    f"**uuid:** {ui_code(self.uuid)}",
                    f"**access:** {ui_code('survival revoked')}",
                ]),
                color=discord.Color.green(),
            ),
            view=None,
        )
        self.stop()

    @discord.ui.button(label="❌ Cancel", style=discord.ButtonStyle.grey)
    async def cancel(self, interaction: discord.Interaction, button: discord.ui.Button):
        if interaction.user.id != self.discord_user_id:
            await interaction.response.send_message("⚠ This is not your unlink request.", ephemeral=True)
            return

        await interaction.response.edit_message(
            embed=discord.Embed(
                title=f"{UI_ICONS['link']} Unlink",
                description="Unlink cancelled.",
                color=discord.Color.light_grey(),
            ),
            view=None,
        )
        self.stop()

# ============================================================
# Discord: MC lookup / whois
# ============================================================

@mc.command(name="lookup", description="Look up a Minecraft UUID from a username (or username from UUID)")
@app_commands.describe(query="Minecraft username or UUID")
async def mc_lookup(interaction: discord.Interaction, query: str):
    require_guild(interaction)
    await defer_ephemeral(interaction)

    try:
        q = query.strip()
        if is_uuid(q):
            tmp = await run_timeout(interaction, "Mojang lookup", mc_lookup_uuid(q), 6.0)
        else:
            tmp = await run_timeout(interaction, "Mojang lookup", mc_lookup_name(q), 6.0)

        if tmp is None:
            return

        name, uuid, source = tmp
        if source == "timeout":
            await followup_ephemeral(
                interaction,
                ui_md_card(f"{UI_ICONS['admin']} **MC Lookup**", [f"**error:** {ui_code('timeout')}", f"**hint:** try again in a moment"]),
            )
            return
        if source == "error" or str(source).startswith("http_"):
            await followup_ephemeral(
                interaction,
                ui_md_card(f"{UI_ICONS['admin']} **MC Lookup**", [f"**error:** {ui_code('lookup failed')}", f"**source:** {ui_code(source)}"]),
            )
            return
        if not name or not uuid:
            await followup_ephemeral(
                interaction,
                ui_md_card(f"{UI_ICONS['admin']} **MC Lookup**", [f"**result:** {ui_code('not found')}"]),
            )
            return

        await followup_ephemeral(
            interaction,
            ui_md_card(
                f"{UI_ICONS['admin']} **MC Lookup**",
                [f"**name:** {ui_code(name)}", f"**uuid:** {ui_code(uuid)}", f"**source:** {ui_code(source)}"],
            ),
        )
    except Exception as e:
        print(f"[Orbis] mc_lookup failed: {e!r}")
        await followup_ephemeral(
            interaction,
            ui_md_card(f"{UI_ICONS['admin']} **MC Lookup**", [f"**error:** {ui_code('exception')}", f"**hint:** check bot logs"]),
        )

@mc.command(name="whois", description="Show the Discord<->Minecraft link for a player by username/uuid")
@app_commands.describe(query="Minecraft username or UUID")
async def mc_whois(interaction: discord.Interaction, query: str):
    require_guild(interaction)

    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(
            interaction,
            ui_md_card(f"{UI_ICONS['admin']} **MC Whois**", [f"**error:** {ui_code('no permission')}"]),
        )
        return

    await defer_ephemeral(interaction)

    q = query.strip()
    uuid = normalize_uuid(q) if is_uuid(q) else None
    ign = None

    if not uuid:
        tmp = await run_timeout(interaction, "Mojang lookup", mc_lookup_name(q), 6.0)
        if tmp is None:
            return
        ign, uuid, source = tmp
        if source == "timeout":
            await followup_ephemeral(
                interaction,
                ui_md_card(f"{UI_ICONS['admin']} **MC Whois**", [f"**error:** {ui_code('timeout')}", f"**hint:** try again later"]),
            )
            return
        if source == "error" or str(source).startswith("http_"):
            await followup_ephemeral(
                interaction,
                ui_md_card(f"{UI_ICONS['admin']} **MC Whois**", [f"**error:** {ui_code('lookup failed')}", f"**source:** {ui_code(source)}"]),
            )
            return

    if not uuid:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **MC Whois**", [f"**result:** {ui_code('not found')}"]))
        return

    status = await linked_status(uuid)
    if not status.get("linked"):
        await followup_ephemeral(
            interaction,
            ui_md_card(
                f"{UI_ICONS['admin']} **MC Whois**",
                [f"**linked:** {ui_code(False)}", f"**uuid:** {ui_code(uuid)}"],
            ),
        )
        return

    did = status.get("discord_id")
    user = interaction.guild.get_member(did) if interaction.guild and did else None
    mention = user.mention if user else ui_code(did)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['admin']} **MC Whois**",
            [f"**mc:** {ui_code(status.get('ign') or ign or 'unknown')}", f"**uuid:** {ui_code(uuid)}", f"**discord:** {mention}"],
        ),
    )

# ============================================================
# Discord: Debug
# ============================================================

BOT_START_TS = now_ts()
SERVER_LAST_SEEN: dict[str, tuple[int, str | None]] = {}
SERVER_METRICS: dict[str, dict[str, Any]] = {}

# Servers optionally reported by Velocity (best-effort).
PROXY_REPORTED_SERVERS: set[str] = set()

def mark_server_seen(server: str, ip: str | None) -> None:
    SERVER_LAST_SEEN[server] = (now_ts(), ip)

def _parse_players(raw: str | None) -> tuple[int | None, int | None]:
    if not raw:
        return None, None
    s = str(raw).strip()
    if not s:
        return None, None
    if "/" in s:
        a, b = s.split("/", 1)
        try:
            return int(a.strip()), int(b.strip())
        except Exception:
            return None, None
    try:
        return int(s), None
    except Exception:
        return None, None

def _parse_float(raw: str | None) -> float | None:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    try:
        return float(s)
    except Exception:
        return None

def update_server_metrics(server: str, headers: Mapping[str, str]) -> None:
    online, maxp = _parse_players(headers.get("x-orbis-players"))
    tps = _parse_float(headers.get("x-orbis-tps"))
    mspt = _parse_float(headers.get("x-orbis-mspt"))
    ver = (headers.get("x-orbis-version") or "").strip()
    if online is None and tps is None and mspt is None and not ver:
        return
    SERVER_METRICS[server] = {
        "ts": now_ts(),
        "online": online,
        "max": maxp,
        "tps": tps,
        "mspt": mspt,
        "ver": ver[:120],
    }


# Persisted heartbeats/meta (best-effort; rate-limited)
HB_DB_LAST_WRITE: dict[str, int] = {}

def _merge_meta(base: dict[str, Any] | None, patch: dict[str, Any] | None) -> dict[str, Any]:
    out: dict[str, Any] = dict(base or {})
    if patch:
        for k, v in patch.items():
            out[k] = v
    return out

async def db_upsert_server_heartbeat(server: str, ip: str | None, meta_patch: dict[str, Any] | None = None, *, force: bool = False) -> None:
    """Upsert server_heartbeats with optional meta patch. Rate-limited to avoid write spam."""
    assert DB is not None
    s = normalize_server(server)
    if not s:
        return
    now = now_ts()
    lastw = HB_DB_LAST_WRITE.get(s, 0)
    if (not force) and (now - lastw) < HB_DB_WRITE_MIN_SECONDS:
        return
    HB_DB_LAST_WRITE[s] = now

    row = await db_fetchone("SELECT meta FROM server_heartbeats WHERE server=?", (s,))
    base_meta = {}
    if row and row["meta"]:
        with contextlib.suppress(Exception):
            base_meta = json.loads(row["meta"]) if row["meta"] else {}
    meta = _merge_meta(base_meta, meta_patch)
    meta_json = json.dumps(meta, ensure_ascii=False)

    await DB.execute(
        "INSERT INTO server_heartbeats(server, last_seen, last_ip, meta) VALUES(?,?,?,?) "
        "ON CONFLICT(server) DO UPDATE SET last_seen=excluded.last_seen, last_ip=excluded.last_ip, meta=excluded.meta",
        (s, now, ip, meta_json),
    )
    await DB.commit()

async def db_get_server_heartbeat(server: str) -> dict[str, Any] | None:
    assert DB is not None
    s = normalize_server(server)
    if not s:
        return None
    row = await db_fetchone("SELECT last_seen, last_ip, meta FROM server_heartbeats WHERE server=?", (s,))
    if not row:
        return None
    meta = {}
    if row["meta"]:
        with contextlib.suppress(Exception):
            meta = json.loads(row["meta"]) if row["meta"] else {}
    return {"last_seen": int(row["last_seen"]), "last_ip": row["last_ip"], "meta": meta}

async def agent_supports(server: str, cap: str) -> bool:
    """Check if the last-known agent heartbeat advertised a capability."""
    if DB is None:
        return False
    hb = await db_get_server_heartbeat(server)
    if not hb:
        return False
    meta = hb.get("meta") or {}
    caps = meta.get("agent_caps") or meta.get("capabilities") or []
    try:
        return str(cap).upper() in {str(c).upper() for c in (caps or [])}
    except Exception:
        return False



async def get_status_servers() -> list[str]:
    """
    Servers shown in /status:
    - If STATUS_SERVERS_OVERRIDE is set, use it.
    - Otherwise, union of:
      - servers that have polled /actions/poll/<server>
      - servers defined in server_policies (future servers)
      - servers optionally reported by Velocity (X-Orbis-Servers / ?servers=)
      - servers with persisted heartbeats in DB (survives bot restarts)
    """
    if STATUS_SERVERS_OVERRIDE:
        return sorted(set(STATUS_SERVERS_OVERRIDE))

    servers = set(SERVER_LAST_SEEN.keys()) | set(PROXY_REPORTED_SERVERS)

    if DB is not None:
        # Include policy-defined servers (so new servers appear even before first poll).
        with contextlib.suppress(Exception):
            rows = await db_fetchall("SELECT server FROM server_policies")
            for r in rows:
                s = str(r["server"] or "").strip().lower()
                if s:
                    servers.add(s)

        # Include servers with persisted heartbeats.
        with contextlib.suppress(Exception):
            rows = await db_fetchall("SELECT server FROM server_heartbeats")
            for r in rows:
                s = str(r["server"] or "").strip().lower()
                if s:
                    servers.add(s)

    return sorted(servers)


def pretty_server_name(server: str) -> str:
    s = normalize_server(server)
    if not s:
        return server
    s = s.replace("_", " ").replace("-", " ")
    return " ".join(p.capitalize() for p in s.split())

def short_version(raw: str) -> str:
    s = str(raw).strip()
    if not s:
        return ""
    m = re.search(r"(\d+\.\d+(?:\.\d+)?)", s)
    if m:
        return m.group(1)
    return (s[:32] + "…") if len(s) > 33 else s

def fmt_age(seconds: int) -> str:
    if seconds < 0:
        seconds = 0
    if seconds < 60:
        return f"{seconds}s"
    if seconds < 3600:
        return f"{seconds//60}m"
    return f"{seconds//3600}h"

@debug.command(name="whoami", description="Show your Orbis permission tier")
async def debug_whoami(interaction: discord.Interaction):
    require_guild(interaction)
    member = interaction.user if isinstance(interaction.user, discord.Member) else None
    tier = perm_tier(member) if member else "member"
    await respond_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['admin']} **WhoAmI**",
            [f"**tier:** {ui_code(tier)}", f"**user_id:** {ui_code(interaction.user.id)}"],
        ),
    )

@debug.command(name="status", description="Show server status (same as /status)")
async def debug_status(interaction: discord.Interaction):
    await status_cmd(interaction)

@tree.command(name="status", description="Show Orbis server status (helpers+)", guild=discord.Object(id=GUILD_ID))
async def status_cmd(interaction: discord.Interaction):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(
            interaction,
            ui_md_card(f"{UI_ICONS['status']} **Orbis Status**", [f"**error:** {ui_code('no permission')}"]),
        )
        return
    await defer_ephemeral(interaction)

    now = now_ts()
    servers = await get_status_servers()

    title = f"{UI_ICONS['status']} **Orbis Status**"
    lines: list[str] = []
    lines.append(f"**bot:** {ui_code('UP')}  uptime {ui_code(fmt_age(now - BOT_START_TS))}")

    if not servers:
        lines.append(f"**servers:** {ui_code('NONE')} (no heartbeats yet)")
        await followup_ephemeral(interaction, ui_md_card(title, lines))
        return

    ordered = (["proxy"] if "proxy" in servers else []) + [s for s in servers if s != "proxy"]

    for s in ordered:
        pretty = pretty_server_name(s)

        last = SERVER_LAST_SEEN.get(s)
        hb_meta: dict[str, Any] = {}
        if DB is not None:
            with contextlib.suppress(Exception):
                hb = await db_get_server_heartbeat(s)
                if hb:
                    hb_meta = hb.get('meta') or {}
                    if not last:
                        last = (int(hb['last_seen']), hb.get('last_ip'))

        pol = None
        if DB is not None:
            with contextlib.suppress(Exception):
                pol = await get_policy(s)
        maintenance = bool(pol and pol.get("maintenance", False))

        if not last:
            symbol = UI_ICONS["maint"] if maintenance else UI_ICONS["offline"]
            label = "MAINT" if maintenance else "OFFLINE"
            lines.append(f"{symbol} **{pretty}** {ui_code(label)}  {ui_code('no heartbeat')}")
            continue

        ts, _ip = last
        age = max(0, now - ts)
        up = age <= STATUS_UP_SECONDS


        metrics = SERVER_METRICS.get(s) or {}
        if (not metrics) and hb_meta:
            # Prefer persisted poll metrics, then agent-reported metrics.
            m = hb_meta.get("metrics") if isinstance(hb_meta.get("metrics"), dict) else {}
            am = hb_meta.get("agent_metrics") if isinstance(hb_meta.get("agent_metrics"), dict) else {}
            if m:
                metrics = m
            elif am:
                # Normalize agent metrics into the same shape used by /status.
                metrics = {
                    "ts": hb_meta.get("agent_ts") or hb_meta.get("ts") or now_ts(),
                    "online": am.get("players_online") or am.get("online"),
                    "max": am.get("players_max") or am.get("max"),
                    "tps": am.get("tps"),
                    "mspt": am.get("mspt"),
                    "ver": am.get("server_version") or am.get("ver") or "",
                }

        online = metrics.get("online")
        maxp = metrics.get("max")
        try:
            online = int(online) if online is not None else None
        except Exception:
            online = None
        try:
            maxp = int(maxp) if maxp is not None else None
        except Exception:
            maxp = None

        tps = _parse_float(metrics.get("tps"))
        mspt = _parse_float(metrics.get("mspt"))
        ver = (str(metrics.get("ver") or '')).strip()
        agent_ver = (str(hb_meta.get("agent_version") or "")).strip() if hb_meta else ""

        if maintenance:
            symbol = UI_ICONS["maint"]
            label = "MAINT"
        elif not up:
            symbol = UI_ICONS["offline"]
            label = "OFFLINE"
        else:
            degraded = False
            if tps is not None and tps < STATUS_TPS_WARN:
                degraded = True
            if mspt is not None and mspt > STATUS_MSPT_WARN:
                degraded = True
            if degraded:
                symbol = UI_ICONS["degraded"]
                label = "DEGRADED"
            else:
                symbol = UI_ICONS["online"]
                label = "ONLINE"

        parts: list[str] = [f"{symbol} **{pretty}** {ui_code(label)}"]

        if online is not None:
            if maxp is not None:
                parts.append(ui_code(f"players {online}/{maxp}"))
            else:
                parts.append(ui_code(f"players {online}"))
        if tps is not None:
            parts.append(ui_code(f"tps {tps:.1f}"))
        if mspt is not None:
            parts.append(ui_code(f"mspt {mspt:.1f}"))
        if ver:
            parts.append(ui_code(f"ver {short_version(ver)}"))
        if agent_ver:
            parts.append(ui_code(f"agent {agent_ver}"))
        parts.append(ui_code(f"last {fmt_age(age)}"))

        lines.append("  ".join(parts))

    await followup_ephemeral(interaction, ui_md_card(title, lines))

@debug.command(name="macros", description="List safe macro commands (helper/admin)")
async def debug_macros(interaction: discord.Interaction):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(
            interaction,
            ui_md_card(f"{UI_ICONS['admin']} **Macros**", [f"**error:** {ui_code('no permission')}"]),
        )
        return
    await defer_ephemeral(interaction)

    lines = [
        "**Safe macros** (`/orbis macro ...`)",
        "• ban / unban (admin)",
        "• whitelist_add / whitelist_remove (admin)",
        "• broadcast_proxy (helper) / broadcast_server (admin)",
        "• lp_group_add / lp_group_remove (admin)",
        "• lp_prefix_set / lp_prefix_clear (admin)",
    ]
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Macros**", lines))

@debug.command(name="heartbeat", description="Show last poll time for a server (helper)")
@app_commands.describe(server="Server name (proxy/survival/lobby/...)")
async def debug_heartbeat(interaction: discord.Interaction, server: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['status']} **Heartbeat**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    s = server.strip().lower()
    now = now_ts()
    last = SERVER_LAST_SEEN.get(s)
    if not last:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['status']} **Heartbeat**", [f"**server:** {ui_code(s)}", f"**state:** {ui_code('UNKNOWN')}", f"**detail:** {ui_code('no polls yet')}"]))
        return
    ts, ip = last
    age = now - ts
    state = "UP" if age <= STATUS_UP_SECONDS else "DOWN"
    extras = [f"**ip:** {ui_code(ip)}"] if ip else []
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['status']} **Heartbeat**", [f"**server:** {ui_code(s)}", f"**state:** {ui_code(state)}", f"**last:** {ui_code(fmt_age(age))}"] + extras))

@debug.command(name="dbstats", description="DB + queue stats (admin)")
async def debug_dbstats(interaction: discord.Interaction):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **DB Stats**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    pending = await db_fetchall("SELECT server, status, COUNT(1) AS c FROM actions GROUP BY server, status ORDER BY server, status")
    lines: list[str] = []
    lines.append(f"**audit_queue:** {ui_code(AUDIT_Q.qsize())}")
    lines.append(f"**nonce_cache:** {ui_code(len(_NONCE_CACHE))}")
    for r in pending:
        lines.append(f"**actions[{r['server']}:{r['status']}]:** {ui_code(r['c'])}")
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **DB Stats**", lines))

@debug.command(name="access", description="Check whether a UUID is allowed to join a server (admin)")
@app_commands.describe(uuid="Player UUID", server="Server name (default: survival)")
async def debug_access(interaction: discord.Interaction, uuid: str, server: str = "survival"):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Check**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    u = normalize_uuid(uuid)
    s = normalize_server(server)
    if not is_uuid(u) or not s:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Check**", [f"**error:** {ui_code('invalid uuid or server')}"]))
        return

    allowed = await server_allowed(u, s)
    linked = await is_linked(u)
    entitled = await has_server_access(u, s)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['admin']} **Access Check**",
            [
                f"**uuid:** {ui_code(u)}",
                f"**server:** {ui_code(s)}",
                f"**linked:** {ui_code(bool(linked))}",
                f"**entitled:** {ui_code(bool(entitled))}",
                f"**allowed:** {ui_code(bool(allowed))}",
            ],
        ),
    )

@debug.command(name="recent_actions", description="Show recent actions for a server (admin)")
@app_commands.describe(server="Server name (proxy/survival/lobby/...)", limit="Max rows (default 10)")
async def debug_recent_actions(interaction: discord.Interaction, server: str, limit: int = 10):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Recent Actions**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    s = server.strip().lower()
    n = max(1, min(int(limit), 25))

    assert DB is not None
    rows = await db_fetchall(
        "SELECT id, type, status, last_error FROM actions WHERE server=? ORDER BY id DESC LIMIT ?",
        (s, n),
    )
    if not rows:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Recent Actions**", [f"**server:** {ui_code(s)}", f"**result:** {ui_code('none')}"]))
        return

    lines: list[str] = [f"**server:** {ui_code(s)}"]
    for r in rows:
        err = (r["last_error"] or "")
        err_s = f" · {truncate(err, 80)}" if err else ""
        lines.append(f"#{r['id']} {ui_code(r['status'])} {ui_code(r['type'])}{err_s}")

    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Recent Actions**", lines))

async def _ticket_category(guild: discord.Guild) -> discord.CategoryChannel | None:
    if TICKET_CATEGORY_ID:
        cat = guild.get_channel(TICKET_CATEGORY_ID)
        if isinstance(cat, discord.CategoryChannel):
            return cat
    return None

# Ticket departments + panels cache (used to build persistent views without awaiting inside __init__)
@dataclass
class TicketDept:
    key: str
    label: str
    category_id: int | None
    support_role_id: int | None
    log_channel_id: int | None
    is_enabled: bool

TICKET_DEPTS: dict[str, TicketDept] = {}
TICKET_PANELS: dict[int, dict[str, Any]] = {}

async def refresh_ticket_dept_cache() -> None:
    """Load departments from DB. If none exist, seed a single 'support' dept from env."""
    assert DB is not None
    rows = await db_fetchall(
        "SELECT key, label, category_id, support_role_id, log_channel_id, is_enabled "
        "FROM ticket_departments WHERE is_enabled=1 ORDER BY key ASC"
    )
    depts: dict[str, TicketDept] = {}
    for r in rows:
        key = (r["key"] or "").strip().lower()
        if not key:
            continue
        depts[key] = TicketDept(
            key=key,
            label=(r["label"] or key.title())[:50],
            category_id=int(r["category_id"]) if r["category_id"] is not None else None,
            support_role_id=int(r["support_role_id"]) if r["support_role_id"] is not None else None,
            log_channel_id=int(r["log_channel_id"]) if r["log_channel_id"] is not None else None,
            is_enabled=bool(r["is_enabled"]),
        )

    if not depts:
        depts["support"] = TicketDept(
            key="support",
            label="Support",
            category_id=TICKET_CATEGORY_ID if TICKET_CATEGORY_ID else None,
            support_role_id=SUPPORT_ROLE_ID if SUPPORT_ROLE_ID else None,
            log_channel_id=TICKET_LOG_CHANNEL_ID if TICKET_LOG_CHANNEL_ID else None,
            is_enabled=True,
        )

    TICKET_DEPTS.clear()
    TICKET_DEPTS.update(depts)

async def refresh_ticket_panel_cache() -> None:
    """Load active panels for persistent view restore."""
    assert DB is not None
    rows = await db_fetchall(
        "SELECT id, channel_id, message_id, title, description, status "
        "FROM ticket_panels WHERE status='active' AND message_id IS NOT NULL AND message_id>0"
    )
    panels: dict[int, dict[str, Any]] = {}
    for r in rows:
        panels[int(r["id"])] = {
            "channel_id": int(r["channel_id"]),
            "message_id": int(r["message_id"]),
            "title": r["title"] or "",
            "description": r["description"] or "",
            "status": r["status"],
        }
    TICKET_PANELS.clear()
    TICKET_PANELS.update(panels)

def _safe_channel_name(base: str) -> str:
    base = (base or "").strip().lower()
    base = re.sub(r"[^a-z0-9\-]", "-", base)
    base = re.sub(r"-{2,}", "-", base).strip("-")
    return (base[:90] or "ticket")

async def build_ticket_transcript(ch: discord.TextChannel, limit: int = 200) -> bytes:
    """Build a simple plaintext transcript."""
    msgs: list[discord.Message] = []
    async for m in ch.history(limit=max(1, min(limit, 500)), oldest_first=False):
        msgs.append(m)
    msgs.reverse()

    out_lines: list[str] = []
    for m in msgs:
        ts = m.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        author = f"{m.author} ({m.author.id})"
        content = (m.content or "").replace("\r", "").replace("\n", "\\n")
        attach = ""
        if m.attachments:
            attach = " | attachments: " + ", ".join(a.url for a in m.attachments[:5])
        out_lines.append(f"[{ts}] {author}: {content}{attach}")

    data = ("\n".join(out_lines)).encode("utf-8", errors="replace")
    return data[:900_000]

PERSISTENT_VIEWS_LOADED = False

async def restore_persistent_views_once() -> None:
    """Register persistent Views for running giveaways + ticket panels after connect."""
    global PERSISTENT_VIEWS_LOADED
    if PERSISTENT_VIEWS_LOADED:
        return
    PERSISTENT_VIEWS_LOADED = True

    assert DB is not None

    # Running giveaways
    rows = await db_fetchall(
        "SELECT id, message_id FROM giveaways "
        "WHERE status='running' AND ends_at>? AND message_id IS NOT NULL AND message_id>0",
        (now_ts(),),
    )
    for r in rows:
        gid = int(r["id"])
        mid = int(r["message_id"])
        try:
            client.add_view(GiveawayView(gid), message_id=mid)
        except Exception as e:
            print(f"[Orbis] persistent view: giveaway {gid} add_view failed: {e!r}")

    # Ticket panels
    await refresh_ticket_panel_cache()
    for pid, meta in TICKET_PANELS.items():
        mid = int(meta["message_id"])
        try:
            client.add_view(TicketPanelView(int(pid)), message_id=mid)
        except Exception as e:
            print(f"[Orbis] persistent view: ticket panel {pid} add_view failed: {e!r}")


@debug.command(name="reload", description="Reload DB-backed caches (admin)")
async def debug_reload(interaction: discord.Interaction):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Reload**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)
    await refresh_ticket_dept_cache()
    await refresh_ticket_panel_cache()
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Reload**", [f"**status:** {ui_code('ok')}", f"**ticket_depts:** {ui_code(len(TICKET_DEPTS))}", f"**ticket_panels:** {ui_code(len(TICKET_PANELS))}", f"**features:** {ui_code(len(SOCIAL_CFG) if isinstance(SOCIAL_CFG, dict) else 0)}", f"**rewards:** {ui_code(len(REWARDS_CFG))}"]))

@debug.command(name="tebex_last", description="Show recent Tebex webhook events (admin)")
@app_commands.describe(limit="How many events (max 10)")
async def debug_tebex_last(interaction: discord.Interaction, limit: int = 5):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Tebex Events**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    n = max(1, min(10, int(limit or 5)))
    assert DB is not None
    rows = await db_fetchall("SELECT id, created_at, type, subject FROM tebex_events ORDER BY id DESC LIMIT ?", (n,))
    if not rows:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Tebex Events**", [f"**result:** {ui_code('none')}"]))
        return

    lines = [f"**showing:** {ui_code(len(rows))}"]
    for r in rows:
        lines.append(f"#{int(r['id'])} {ui_code(r.get('type') or '-')} {ui_code(r.get('subject') or '-') } {ui_code(fmt_ts(int(r.get('created_at') or 0)))}")

    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Tebex Events**", lines))

@debug.command(name="tebex_event", description="Show one Tebex event payload (truncated) (admin)")
@app_commands.describe(event_id="Webhook event id")
async def debug_tebex_event(interaction: discord.Interaction, event_id: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Tebex Event**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    eid = (event_id or "").strip()
    try:
        eid_i = int(eid)
    except Exception:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Tebex Event**", [f"**error:** {ui_code('invalid id')}"]))
        return

    assert DB is not None
    row = await db_fetchone("SELECT id, created_at, type, subject, json FROM tebex_events WHERE id=?", (eid_i,))
    if not row:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Tebex Event**", [f"**error:** {ui_code('not found')}", f"**id:** {ui_code(eid_i)}"]))
        return

    payload = row.get("json") or ""
    payload_snip = truncate(payload, 1400)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['admin']} **Tebex Event**",
            [
                f"**id:** {ui_code(int(row['id']))}",
                f"**type:** {ui_code(row.get('type') or '-')}",
                f"**subject:** {ui_code(row.get('subject') or '-')}",
                f"**created:** {ui_code(fmt_ts(int(row.get('created_at') or 0)))}",
                "",
                f"```json\n{payload_snip}\n```",
            ],
        ),
    )


# ============================================================
# Discord: Ticket Panels (persistent)
# ============================================================



# ============================================================
# Tickets: operations (claim/assign, add/remove user, autoclose)
# ============================================================

async def _ticket_row_for_channel(channel_id: int) -> Optional[aiosqlite.Row]:
    assert DB is not None
    return await db_fetchone("SELECT * FROM tickets WHERE channel_id=?", (channel_id,))

async def _touch_ticket_activity(channel_id: int) -> None:
    """Update last activity and clear reminder flag for an open ticket."""
    assert DB is not None
    await DB.execute(
        "UPDATE tickets SET last_activity_at=?, reminded_at=NULL WHERE channel_id=? AND status='open'",
        (now_ts(), channel_id),
    )
    await DB.commit()

async def _close_ticket_internal(
    guild: discord.Guild,
    channel: discord.TextChannel,
    row: Mapping[str, Any],
    reason: str,
    closer_discord_id: Optional[int],
    system: bool,
) -> None:
    """Close a ticket without needing an interaction (used by autoclose)."""
    assert DB is not None

    # Idempotent close
    if (row.get("status") or "").lower() != "open":
        return

    await DB.execute(
        "UPDATE tickets SET status='closed', closed_at=?, close_reason=?, closer_discord_id=? WHERE channel_id=?",
        (now_ts(), truncate(reason, 800), closer_discord_id, channel.id),
    )
    await DB.commit()

    who = f"<@{closer_discord_id}>" if closer_discord_id else ("system" if system else "unknown")
    with contextlib.suppress(Exception):
        await channel.send(f"✅ Ticket closed by {who}. **Reason:** {truncate(reason, 800)}")

    await log_to_channel(
        TICKET_LOG_CHANNEL_ID,
        f"🎟️ Ticket closed: #{row.get('id')} channel={channel.id} by={closer_discord_id} system={system} reason={truncate(reason, 200)}",
    )

    # Transcript best-effort
    dept_key = ((row.get("dept_key") or "support") if isinstance(row, Mapping) else "support").strip().lower()
    dept = TICKET_DEPTS.get(dept_key) or TICKET_DEPTS.get("support")
    log_chan_id = (dept.log_channel_id if dept and dept.log_channel_id else TICKET_LOG_CHANNEL_ID)

    try:
        data = await asyncio.wait_for(build_ticket_transcript(channel, limit=200), timeout=10.0)
        if data:
            os.makedirs("transcripts", exist_ok=True)
            tpath = os.path.join("transcripts", f"ticket-{row.get('id')}-{channel.id}.txt")
            with open(tpath, "wb") as f:
                f.write(data)

            with contextlib.suppress(Exception):
                await DB.execute("UPDATE tickets SET transcript_path=? WHERE channel_id=?", (tpath, channel.id))
                await DB.commit()

            logch = guild.get_channel(int(log_chan_id)) if log_chan_id else None
            if isinstance(logch, discord.TextChannel):
                import io as _io
                file = discord.File(fp=_io.BytesIO(data), filename=os.path.basename(tpath))
                embed = discord.Embed(
                    title=f"Ticket #{row.get('id')} transcript",
                    description=f"Channel: {channel.mention}\nClosed by: {who}\nReason: {truncate(reason, 300)}",
                    color=ui_color('ticket'),
                )
                await asyncio.wait_for(logch.send(embed=embed, file=file), timeout=10.0)
    except Exception:
        pass

    # Lock channel: keep visible, disable sending for opener/support
    with contextlib.suppress(Exception):
        opener = guild.get_member(int(row.get("opener_discord_id") or 0))
        support_role = guild.get_role(int((dept.support_role_id if dept and dept.support_role_id else SUPPORT_ROLE_ID) or 0))
        if opener:
            await asyncio.wait_for(channel.set_permissions(opener, send_messages=False, read_message_history=True, view_channel=True), timeout=6.0)
        if support_role:
            await asyncio.wait_for(channel.set_permissions(support_role, send_messages=False, read_message_history=True, view_channel=True, manage_messages=True), timeout=6.0)

async def ticket_watcher() -> None:
    """Auto-remind and auto-close inactive tickets (optional)."""
    if not TICKET_AUTOCLOSE_ENABLED:
        return

    while True:
        await asyncio.sleep(max(15, int(TICKET_WATCH_INTERVAL_SECONDS)))
        try:
            assert DB is not None
            now = now_ts()
            rows = await db_fetchall(
                "SELECT id, channel_id, opener_discord_id, dept_key, status, created_at, closed_at, "
                "COALESCE(last_activity_at, created_at) AS last_act, reminded_at "
                "FROM tickets WHERE status='open'"
            )

            for r in rows:
                ch_id = int(r["channel_id"])
                last_act = int(r["last_act"] or 0)
                reminded_at = r["reminded_at"]
                inactive_s = max(0, now - last_act)

                # Reminder
                if TICKET_REMINDER_HOURS > 0 and reminded_at is None:
                    if inactive_s >= int(TICKET_REMINDER_HOURS * 3600):
                        ch = client.get_channel(ch_id)
                        if isinstance(ch, discord.TextChannel) and ch.guild:
                            with contextlib.suppress(Exception):
                                await ch.send(
                                    f"⏳ Inactivity reminder: this ticket will auto-close after **{TICKET_AUTOCLOSE_HOURS}h** of no messages."
                                )
                            await DB.execute("UPDATE tickets SET reminded_at=? WHERE channel_id=?", (now, ch_id))
                            await DB.commit()

                # Autoclose
                if TICKET_AUTOCLOSE_HOURS > 0 and inactive_s >= int(TICKET_AUTOCLOSE_HOURS * 3600):
                    ch = client.get_channel(ch_id)
                    if isinstance(ch, discord.TextChannel) and ch.guild:
                        row = await _ticket_row_for_channel(ch_id)
                        if row:
                            await _close_ticket_internal(
                                ch.guild,
                                ch,
                                dict(row),
                                reason="Auto-closed due to inactivity.",
                                closer_discord_id=None,
                                system=True,
                            )
        except Exception:
            pass

class TicketDeptSelect(discord.ui.Select):
    def __init__(self, panel_id: int):
        self.panel_id = panel_id

        opts: list[discord.SelectOption] = []
        for d in list(TICKET_DEPTS.values())[:25]:
            opts.append(discord.SelectOption(label=d.label, value=d.key))

        super().__init__(
            placeholder="Select a department…",
            min_values=1,
            max_values=1,
            options=opts or [discord.SelectOption(label="Support", value="support")],
            custom_id=f"orbis_ticket_panel_select:{panel_id}",
        )

    async def callback(self, interaction: discord.Interaction):
        require_guild(interaction)
        await ack_working(interaction, "Creating your ticket…")
        key = (self.values[0] if self.values else "support").strip().lower()
        await run_safe(interaction, "Ticket open", create_ticket_for_dept(interaction, key, panel_id=self.panel_id), 25.0)

class TicketPanelView(discord.ui.View):
    def __init__(self, panel_id: int):
        super().__init__(timeout=None)
        self.panel_id = panel_id
        self.add_item(TicketDeptSelect(panel_id))

async def create_ticket_for_dept(interaction: discord.Interaction, dept_key: str, panel_id: int | None = None, reason: str | None = None):
    """Create (or reuse) a ticket channel for a given department."""
    if not interaction.guild or not isinstance(interaction.channel, (discord.TextChannel, discord.DMChannel, discord.GroupChannel, type(None))):
        # channel check is loose; ticket creation uses guild
        pass
    guild = interaction.guild
    if not guild or not isinstance(interaction.user, (discord.Member, discord.User)):
        return

    key = (dept_key or "support").strip().lower()
    dept = TICKET_DEPTS.get(key) or TICKET_DEPTS.get("support")
    if not dept:
        await finalize_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Tickets**", [f"**error:** {ui_code('departments not configured')}"]))
        return

    assert DB is not None

    existing = await db_fetchone(
        "SELECT channel_id FROM tickets WHERE opener_discord_id=? AND status='open' AND dept_key=? ORDER BY id DESC LIMIT 1",
        (interaction.user.id, dept.key),
    )
    if existing:
        ch = guild.get_channel(int(existing["channel_id"]))
        if isinstance(ch, discord.TextChannel):
            await finalize_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Tickets**", [f"**error:** {ui_code('already open')}", f"**channel:** {ch.mention}"]))
            return

    category = None
    if dept.category_id:
        _cat = guild.get_channel(dept.category_id)
        if isinstance(_cat, discord.CategoryChannel):
            category = _cat
    if category is None:
        category = await _ticket_category(guild)

    overwrites = {guild.default_role: discord.PermissionOverwrite(view_channel=False)}
    if isinstance(interaction.user, discord.Member):
        overwrites[interaction.user] = discord.PermissionOverwrite(view_channel=True, send_messages=True, read_message_history=True)

    support_role_id = dept.support_role_id or SUPPORT_ROLE_ID
    support_role = guild.get_role(int(support_role_id)) if support_role_id else None
    if support_role:
        overwrites[support_role] = discord.PermissionOverwrite(view_channel=True, send_messages=True, read_message_history=True, manage_messages=True)

    admin_role = guild.get_role(ADMIN_ROLE_ID) if ADMIN_ROLE_ID else None
    if admin_role:
        overwrites[admin_role] = discord.PermissionOverwrite(view_channel=True, send_messages=True, read_message_history=True, manage_channels=True)

    name = _safe_channel_name(f"{dept.key}-{interaction.user.name}")

    ch = await run_timeout(
        interaction,
        "Ticket create",
        guild.create_text_channel(name=name, category=category, overwrites=overwrites, reason=f"Ticket opened by {interaction.user.id}"),
        12.0,
    )
    if ch is None:
        return

    cur = await DB.execute(
        "INSERT INTO tickets (channel_id, opener_discord_id, status, created_at, dept_key, panel_id) VALUES (?,?, 'open', ?, ?, ?)",
        (ch.id, interaction.user.id, now_ts(), dept.key, panel_id),
    )
    await DB.commit()
    ticket_id = cur.lastrowid

    # Initialize inactivity tracking
    with contextlib.suppress(Exception):
        await DB.execute("UPDATE tickets SET last_activity_at=?, reminded_at=NULL WHERE id=?", (now_ts(), ticket_id))
        await DB.commit()


    header = f"🎟️ **Ticket #{ticket_id}** opened by {interaction.user.mention}\n"
    header += f"**Department:** {dept.label}\n"
    if reason:
        header += f"**Reason:** {truncate(reason, 800)}\n"
    header += "\nStaff will reply here. Close with `/ticket close <reason>`."

    msg = await run_timeout(interaction, "Ticket post", ch.send(header), 6.0)
    with contextlib.suppress(Exception):
        if isinstance(msg, discord.Message):
            await msg.pin(reason="Ticket header")


    await audit(interaction.user.id, "ticket_open", {"ticket_id": ticket_id, "channel_id": ch.id, "dept": dept.key, "panel_id": panel_id}, True)
    await finalize_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Tickets**", [f"**status:** {ui_code('created')}", f"**channel:** {ch.mention}"]))

@ticket.command(name="dept_set", description="Configure a ticket department (admin)")
@app_commands.describe(key="dept key", label="Label shown in panel", category_id="Category ID (optional)", support_role_id="Support role ID (optional)", log_channel_id="Log channel ID (optional)", enabled="Enable/disable")
async def ticket_dept_set(interaction: discord.Interaction, key: str, label: str, category_id: str = "", support_role_id: str = "", log_channel_id: str = "", enabled: bool = True):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Dept**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    k = (key or "").strip().lower()
    k = re.sub(r"[^a-z0-9_\-]", "", k)[:20]
    if not k:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Dept**", [f"**error:** {ui_code('invalid key')}"]))
        return

    def _to_int(s: str) -> int | None:
        s = (s or "").strip()
        if not s:
            return None
        try:
            return int(s)
        except Exception:
            return None

    cat = _to_int(category_id)
    sup = _to_int(support_role_id)
    logc = _to_int(log_channel_id)

    assert DB is not None
    await DB.execute(
        "INSERT INTO ticket_departments (key, label, category_id, support_role_id, log_channel_id, is_enabled, updated_at) "
        "VALUES (?,?,?,?,?,?,?) "
        "ON CONFLICT(key) DO UPDATE SET label=excluded.label, category_id=excluded.category_id, support_role_id=excluded.support_role_id, "
        "log_channel_id=excluded.log_channel_id, is_enabled=excluded.is_enabled, updated_at=excluded.updated_at",
        (k, label[:50], cat, sup, logc, 1 if enabled else 0, now_ts()),
    )
    await DB.commit()
    await refresh_ticket_dept_cache()
    await audit(interaction.user.id, "ticket_dept_set", {"key": k, "label": label, "category_id": cat, "support_role_id": sup, "log_channel_id": logc, "enabled": enabled}, True)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['ticket']} **Ticket Dept**",
            [
                f"**key:** {ui_code(k)}",
                f"**label:** {ui_code(label[:50])}",
                f"**enabled:** {ui_code(bool(enabled))}",
                f"**note:** panels won't auto-update (recreate to refresh)",
            ],
        ),
    )

@ticket.command(name="dept_list", description="List ticket departments (admin)")
async def ticket_dept_list(interaction: discord.Interaction):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Depts**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    if not TICKET_DEPTS:
        await refresh_ticket_dept_cache()

    lines: list[str] = []
    for d in TICKET_DEPTS.values():
        lines.append(f"{ui_code(d.key)}  {d.label}  cat={ui_code(d.category_id or '-')} role={ui_code(d.support_role_id or '-')} log={ui_code(d.log_channel_id or '-')}")
    if not lines:
        lines.append(f"**result:** {ui_code('none')}")
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Depts**", lines))

@ticket.command(name="panel_create", description="Create a ticket panel (admin)")
@app_commands.describe(channel="Channel to post the panel", title="Panel title", description="Panel description")
async def ticket_panel_create(interaction: discord.Interaction, channel: discord.TextChannel, title: str = "Support", description: str = "Open a ticket by choosing a department below."):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Panel**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    if not TICKET_DEPTS:
        await refresh_ticket_dept_cache()

    assert DB is not None
    cur = await DB.execute(
        "INSERT INTO ticket_panels (channel_id, message_id, title, description, created_by, created_at, status) VALUES (?,?,?,?,?,?, 'active')",
        (channel.id, 0, title[:80], description[:400], interaction.user.id, now_ts()),
    )
    await DB.commit()
    panel_id = cur.lastrowid

    embed = discord.Embed(title=title[:256], description=description[:2000], color=ui_color("ticket"))
    embed.set_footer(text="Replies are private. Tickets are logged.")

    view = TicketPanelView(int(panel_id))
    msg = await run_timeout(interaction, "Panel post", channel.send(embed=embed, view=view), 8.0)
    if msg is None:
        return

    await DB.execute("UPDATE ticket_panels SET message_id=? WHERE id=?", (msg.id, panel_id))
    await DB.commit()
    await refresh_ticket_panel_cache()

    with contextlib.suppress(Exception):
        client.add_view(TicketPanelView(int(panel_id)), message_id=msg.id)

    await audit(interaction.user.id, "ticket_panel_create", {"panel_id": panel_id, "channel_id": channel.id, "message_id": msg.id}, True)
    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['ticket']} **Ticket Panel**",
            [f"**status:** {ui_code('created')}", f"**panel_id:** {ui_code(panel_id)}", f"**channel:** {channel.mention}", f"**message:** {ui_code(msg.id)}"],
        ),
    )

@ticket.command(name="panel_list", description="List ticket panels (admin)")
async def ticket_panel_list(interaction: discord.Interaction):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Panels**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    if not TICKET_PANELS:
        await refresh_ticket_panel_cache()

    if not TICKET_PANELS:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Panels**", [f"**result:** {ui_code('none')}"]))
        return

    lines: list[str] = []
    for p in TICKET_PANELS.values():
        chan = interaction.guild.get_channel(p.channel_id) if interaction.guild else None
        chan_s = chan.mention if isinstance(chan, discord.TextChannel) else ui_code(p.channel_id)
        lines.append(f"**id:** {ui_code(p.id)}  **status:** {ui_code(p.status)}  **channel:** {chan_s}  **message:** {ui_code(p.message_id)}")
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Panels**", lines))

@ticket.command(name="panel_remove", description="Deactivate a ticket panel by id (admin)")
@app_commands.describe(panel_id="Panel id to deactivate")
async def ticket_panel_remove(interaction: discord.Interaction, panel_id: int):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Panel**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    pid = int(panel_id)
    assert DB is not None
    await DB.execute("UPDATE ticket_panels SET status='inactive' WHERE id=?", (pid,))
    await DB.commit()
    await refresh_ticket_panel_cache()
    await audit(interaction.user.id, "ticket_panel_remove", {"panel_id": pid}, True)

    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Panel**", [f"**status:** {ui_code('inactive')}", f"**panel_id:** {ui_code(pid)}"]))

@ticket.command(name="open", description="Open a private support ticket")
@app_commands.describe(reason="Short reason / topic")
async def ticket_open(interaction: discord.Interaction, reason: str):
    require_guild(interaction)
    if not interaction.guild:
        return
    await ack_working(interaction, "Creating your ticket…")
    await run_safe(interaction, "Ticket open", create_ticket_for_dept(interaction, "support", panel_id=None, reason=reason), 25.0)

@ticket.command(name="close", description="Close the current ticket")
@app_commands.describe(reason="Reason for closing")
async def ticket_close(interaction: discord.Interaction, reason: str = "Resolved"):
    require_guild(interaction)
    if not interaction.guild or not isinstance(interaction.channel, discord.TextChannel):
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    row = await db_fetchone("SELECT id, opener_discord_id, status, dept_key FROM tickets WHERE channel_id=?", (interaction.channel.id,))
    if not row or row["status"] != "open":
        await followup_ephemeral(interaction, "This channel is not an open ticket.")
        return

    member = interaction.user if isinstance(interaction.user, discord.Member) else None
    if member and not (is_helper(member) or interaction.user.id == row["opener_discord_id"]):
        await followup_ephemeral(interaction, "No permission to close this ticket.")
        return

    await DB.execute("UPDATE tickets SET status='closed', closed_at=?, close_reason=?, closer_discord_id=? WHERE channel_id=?", (now_ts(), reason, interaction.user.id, interaction.channel.id))
    await DB.commit()

    await audit(interaction.user.id, "ticket_close", {"channel_id": interaction.channel.id, "reason": reason}, True)
    _ = await run_timeout(interaction, "Ticket close post", interaction.channel.send(f"✅ Ticket closed by {interaction.user.mention}. **Reason:** {truncate(reason, 800)}"), 6.0)
    await log_to_channel(TICKET_LOG_CHANNEL_ID, f"🎟️ Ticket closed: {interaction.channel.mention} by {interaction.user.id} reason={truncate(reason, 300)}")

    # Transcript (best-effort): send to dept log channel (or global ticket log)
    dept_key = ((row.get("dept_key") or "support") if isinstance(row, dict) else "support").strip().lower()
    dept = TICKET_DEPTS.get(dept_key) or TICKET_DEPTS.get("support")
    log_chan_id = (dept.log_channel_id if dept and dept.log_channel_id else TICKET_LOG_CHANNEL_ID)
    try:
        data = await run_timeout(interaction, "Transcript build", build_ticket_transcript(interaction.channel, limit=200), 10.0)
        if data:
            os.makedirs("transcripts", exist_ok=True)
            tpath = os.path.join("transcripts", f"ticket-{row['id']}-{interaction.channel.id}.txt")
            with open(tpath, "wb") as f:
                f.write(data)

            await DB.execute("UPDATE tickets SET transcript_path=? WHERE channel_id=?", (tpath, interaction.channel.id))
            await DB.commit()

            logch = interaction.guild.get_channel(int(log_chan_id)) if log_chan_id else None
            if isinstance(logch, discord.TextChannel):
                import io as _io
                file = discord.File(fp=_io.BytesIO(data), filename=os.path.basename(tpath))
                embed = discord.Embed(
                    title=f"Ticket #{row['id']} transcript",
                    description=f"Channel: {interaction.channel.mention}\\nClosed by: <@{interaction.user.id}>\\nReason: {truncate(reason, 300)}",
                    color=ui_color('ticket'),
                )
                await run_timeout(interaction, "Transcript send", logch.send(embed=embed, file=file), 10.0)
    except Exception:
        pass

    # Lock channel (keep visible, disable sending)
    with contextlib.suppress(Exception):
        if interaction.guild and isinstance(interaction.channel, discord.TextChannel):
            ch = interaction.channel
            opener = interaction.guild.get_member(int(row["opener_discord_id"]))
            support_role = interaction.guild.get_role(SUPPORT_ROLE_ID) if SUPPORT_ROLE_ID else None
            if opener:
                await run_timeout(interaction, "Ticket lock", ch.set_permissions(opener, send_messages=False, read_message_history=True, view_channel=True), 6.0)
            if support_role:
                await run_timeout(interaction, "Ticket lock", ch.set_permissions(support_role, send_messages=False, read_message_history=True, view_channel=True, manage_messages=True), 6.0)


    

    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket**", [f"**status:** {ui_code('closed')}"]))


@ticket.command(name="claim", description="Claim this ticket (helper)")
async def ticket_claim(interaction: discord.Interaction):
    require_guild(interaction)
    if not interaction.guild or not isinstance(interaction.user, discord.Member) or not isinstance(interaction.channel, discord.TextChannel):
        return
    if not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Claim**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    row = await db_fetchone("SELECT id, status, assigned_to_discord_id FROM tickets WHERE channel_id=?", (interaction.channel.id,))
    if not row or row["status"] != "open":
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Claim**", [f"**error:** {ui_code('not an open ticket')}"]))
        return

    assigned = row.get("assigned_to_discord_id")
    if assigned:
        who = f"<@{int(assigned)}>"
        if int(assigned) == interaction.user.id:
            await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Claim**", [f"**status:** {ui_code('already claimed')}", f"**by:** {who}"]))
        else:
            await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Claim**", [f"**status:** {ui_code('claimed')}", f"**by:** {who}"]))
        return

    await DB.execute(
        "UPDATE tickets SET assigned_to_discord_id=?, assigned_at=?, last_activity_at=? WHERE channel_id=?",
        (interaction.user.id, now_ts(), now_ts(), interaction.channel.id),
    )
    await DB.commit()

    with contextlib.suppress(Exception):
        await interaction.channel.send(f"📌 Ticket claimed by {interaction.user.mention}.")

    await audit(interaction.user.id, "ticket_claim", {"channel_id": interaction.channel.id, "ticket_id": int(row["id"])}, True)
    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['ticket']} **Ticket Claim**",
            [f"**ticket:** {ui_code(int(row['id']))}", f"**by:** {interaction.user.mention}", f"**channel:** {interaction.channel.mention}"],
        ),
    )

@ticket.command(name="unclaim", description="Unclaim this ticket (helper)")
async def ticket_unclaim(interaction: discord.Interaction):
    require_guild(interaction)
    if not interaction.guild or not isinstance(interaction.user, discord.Member) or not isinstance(interaction.channel, discord.TextChannel):
        return
    if not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Unclaim**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    row = await db_fetchone("SELECT id, status, assigned_to_discord_id FROM tickets WHERE channel_id=?", (interaction.channel.id,))
    if not row or row["status"] != "open":
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Unclaim**", [f"**error:** {ui_code('not an open ticket')}"]))
        return

    assigned = row.get("assigned_to_discord_id")
    if not assigned:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Unclaim**", [f"**status:** {ui_code('not claimed')}"]))
        return

    if int(assigned) != interaction.user.id and not is_admin(interaction.user) and interaction.user.id not in OWNER_DISCORD_IDS:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Unclaim**", [f"**error:** {ui_code('only claimant or admin')}"]))
        return

    await DB.execute("UPDATE tickets SET assigned_to_discord_id=NULL, assigned_at=NULL WHERE channel_id=?", (interaction.channel.id,))
    await DB.commit()

    with contextlib.suppress(Exception):
        await interaction.channel.send("📌 Ticket unclaimed.")

    await audit(interaction.user.id, "ticket_unclaim", {"channel_id": interaction.channel.id, "ticket_id": int(row["id"])}, True)
    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['ticket']} **Ticket Unclaim**",
            [f"**ticket:** {ui_code(int(row['id']))}", f"**channel:** {interaction.channel.mention}", f"**status:** {ui_code('unclaimed')}"],
        ),
    )

@ticket.command(name="add_user", description="Add a user to this ticket (helper)")
@app_commands.describe(user="User to add")
async def ticket_add_user(interaction: discord.Interaction, user: discord.Member):
    require_guild(interaction)
    if not interaction.guild or not isinstance(interaction.user, discord.Member) or not isinstance(interaction.channel, discord.TextChannel):
        return
    if not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Add User**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    row = await db_fetchone("SELECT opener_discord_id, status FROM tickets WHERE channel_id=?", (interaction.channel.id,))
    if not row or row["status"] != "open":
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Add User**", [f"**error:** {ui_code('not an open ticket')}"]))
        return

    if user.id == int(row["opener_discord_id"]):
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Add User**", [f"**status:** {ui_code('already opener')}"]))
        return

    with contextlib.suppress(Exception):
        await interaction.channel.set_permissions(user, view_channel=True, send_messages=True, read_message_history=True)
        await interaction.channel.send(f"➕ Added {user.mention} to this ticket.")
    await _touch_ticket_activity(interaction.channel.id)
    await audit(interaction.user.id, "ticket_add_user", {"channel_id": interaction.channel.id, "user": user.id}, True)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['ticket']} **Ticket Add User**",
            [f"**user:** {user.mention}", f"**channel:** {interaction.channel.mention}", f"**status:** {ui_code('added')}"],
        ),
    )

@ticket.command(name="remove_user", description="Remove a user from this ticket (helper)")
@app_commands.describe(user="User to remove")
async def ticket_remove_user(interaction: discord.Interaction, user: discord.Member):
    require_guild(interaction)
    if not interaction.guild or not isinstance(interaction.user, discord.Member) or not isinstance(interaction.channel, discord.TextChannel):
        return
    if not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Remove User**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    row = await db_fetchone("SELECT opener_discord_id, status FROM tickets WHERE channel_id=?", (interaction.channel.id,))
    if not row or row["status"] != "open":
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Remove User**", [f"**error:** {ui_code('not an open ticket')}"]))
        return

    opener_id = int(row["opener_discord_id"] or 0)
    if user.id == opener_id:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Remove User**", [f"**error:** {ui_code('cannot remove opener')}"]))
        return

    with contextlib.suppress(Exception):
        await interaction.channel.set_permissions(user, overwrite=None)
        await interaction.channel.send(f"➖ Removed {user.mention} from this ticket.")
    await _touch_ticket_activity(interaction.channel.id)
    await audit(interaction.user.id, "ticket_remove_user", {"channel_id": interaction.channel.id, "user": user.id}, True)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['ticket']} **Ticket Remove User**",
            [f"**user:** {user.mention}", f"**channel:** {interaction.channel.mention}", f"**status:** {ui_code('removed')}"],
        ),
    )

@ticket.command(name="info", description="Show ticket info (helper)")
async def ticket_info(interaction: discord.Interaction):
    require_guild(interaction)
    if not interaction.guild or not isinstance(interaction.user, discord.Member) or not isinstance(interaction.channel, discord.TextChannel):
        return
    if not is_helper(interaction.user) and interaction.user.id not in OWNER_DISCORD_IDS:
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Info**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    row = await db_fetchone(
        "SELECT id, opener_discord_id, status, dept_key, created_at, closed_at, close_reason, assigned_to_discord_id, "
        "assigned_at, COALESCE(last_activity_at, created_at) AS last_act, reminded_at "
        "FROM tickets WHERE channel_id=?",
        (interaction.channel.id,),
    )
    if not row:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Info**", [f"**error:** {ui_code('not a ticket')}"]))
        return

    opener = f"<@{int(row['opener_discord_id'])}>" if row["opener_discord_id"] else "unknown"
    dept = (row["dept_key"] or "support")
    status = row["status"]
    claimed = row.get("assigned_to_discord_id")
    claimed_txt = f"<@{int(claimed)}>" if claimed else ui_code("none")
    last_act = int(row["last_act"] or 0)
    inactive = max(0, now_ts() - last_act)

    lines = [
        f"**ticket:** {ui_code(int(row['id']))}",
        f"**opener:** {opener}",
        f"**dept:** {ui_code(dept)}",
        f"**status:** {ui_code(status)}",
        f"**claimed:** {claimed_txt}",
        f"**inactive:** {ui_code(format_duration(inactive))}",
    ]
    if TICKET_AUTOCLOSE_ENABLED:
        lines.append(f"**auto-close:** {ui_code(f'{TICKET_AUTOCLOSE_HOURS}h')} (remind {ui_code(f'{TICKET_REMINDER_HOURS}h')})")

    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['ticket']} **Ticket Info**", lines))

# ============================================================
# Discord: Giveaways
# ============================================================

class GiveawayView(discord.ui.View):
    def __init__(self, giveaway_id: int):
        super().__init__(timeout=None)
        self.giveaway_id = giveaway_id

        btn = discord.ui.Button(
            label="Enter",
            style=discord.ButtonStyle.primary,
            custom_id=f"orbis_giveaway_enter:{giveaway_id}",
        )
        btn.callback = self._enter  # type: ignore[attr-defined]
        self.add_item(btn)

    async def _enter(self, interaction: discord.Interaction):
        require_guild(interaction)
        await ack_working(interaction, "Entering…")

        async def _do():
            assert DB is not None
            g = await db_fetchone("SELECT status, required_role_id, blocked_role_id, min_account_age_days FROM giveaways WHERE id=?", (self.giveaway_id,))
            if not g or g["status"] != "running":
                await finalize_ephemeral(interaction, "This giveaway has ended.")
                return None
            if not isinstance(interaction.user, discord.Member):
                await finalize_ephemeral(interaction, "You must be in the server to enter.")
                return None

            # Constraints (optional)
            req_role = int(g.get("required_role_id") or 0)
            blk_role = int(g.get("blocked_role_id") or 0)
            min_age = int(g.get("min_account_age_days") or 0)

            if req_role and not any(r.id == req_role for r in interaction.user.roles):
                await finalize_ephemeral(interaction, "You do not meet the requirements to enter this giveaway.")
                return None
            if blk_role and any(r.id == blk_role for r in interaction.user.roles):
                await finalize_ephemeral(interaction, "You are not eligible to enter this giveaway.")
                return None
            if min_age > 0:
                age_days = (utcnow() - interaction.user.created_at.replace(tzinfo=timezone.utc)).days
                if age_days < min_age:
                    await finalize_ephemeral(interaction, f"Account must be at least {min_age} days old to enter.")
                    return None


            await DB.execute(
                "INSERT OR IGNORE INTO giveaway_entries (giveaway_id, discord_id) VALUES (?,?)",
                (self.giveaway_id, interaction.user.id),
            )
            await DB.commit()
            await finalize_ephemeral(interaction, "✅ Entered!")
            return True

        await run_safe(interaction, "Giveaway enter", _do(), 8.0)

class AuthChallengeView(discord.ui.View):
    """Phase 3 – Discord 2FA: Interactive approve/deny buttons sent via DM."""

    def __init__(self, username: str, challenge_id: str, ip_address: str):
        super().__init__(timeout=300)  # 5 minute timeout
        self.username = username
        self.challenge_id = challenge_id
        self.ip_address = ip_address

    @discord.ui.button(label="✅ Approve Login", style=discord.ButtonStyle.green)
    async def approve(self, interaction: discord.Interaction, button: discord.ui.Button):
        assert DB is not None
        # Verify the challenge is still active (orphan mitigation)
        row = await db_fetchone(
            "SELECT challenge_id, status FROM auth_challenges WHERE LOWER(username)=?",
            (self.username.lower(),),
        )
        if not row or row["challenge_id"] != self.challenge_id:
            await interaction.response.send_message("⚠ This challenge has expired or been replaced.", ephemeral=True)
            self.stop()
            return
        if row["status"] != "pending":
            await interaction.response.send_message(f"ℹ Challenge already {row['status']}.", ephemeral=True)
            self.stop()
            return

        # Mark approved
        await DB.execute(
            "UPDATE auth_challenges SET status='approved' WHERE LOWER(username)=? AND challenge_id=?",
            (self.username.lower(), self.challenge_id),
        )
        # Update IP session cache with normalized IP and expires_at
        approved_now = utcnow()
        expires_iso = (approved_now + timedelta(hours=IP_SESSION_CACHE_TTL_HOURS)).isoformat()
        canonical_ip = normalize_ip(self.ip_address)
        await DB.execute(
            "INSERT OR REPLACE INTO auth_sessions "
            "(username, ip_address, approved_at, challenge_id, expires_at) VALUES (?,?,?,?,?)",
            (self.username.lower(), canonical_ip, approved_now.isoformat(), self.challenge_id, expires_iso),
        )
        await DB.commit()

        # Fire webhook to Velocity to release the player
        try:
            proxy_url = _env("PROXY_WEBHOOK_URL", "")
            if proxy_url:
                assert HTTP is not None
                payload = {"username": self.username, "challenge_id": self.challenge_id, "action": "approve"}
                sig_body = json.dumps(payload).encode()
                ts = str(int(time.time()))
                nonce = secrets.token_hex(16)
                body_hash = sha256_hex(sig_body)
                canon = f"{ts}.{nonce}.POST./proxy/release.{body_hash}"
                shared_secret = _env("API_SHARED_SECRET", "")
                sig = hmac_hex(shared_secret, canon)
                headers = {
                    "Content-Type": "application/json",
                    "X-Orbis-Ts": ts,
                    "X-Orbis-Nonce": nonce,
                    "X-Orbis-Sig": sig,
                }
                await HTTP.post(f"{proxy_url}/proxy/release", content=sig_body, headers=headers, timeout=5.0)
        except Exception as e:
            print(f"[Orbis] auth approve webhook failed for {self.username}: {e!r}")

        await interaction.response.edit_message(
            embed=discord.Embed(title="✅ Login Approved", description=f"**{self.username}** has been approved.", color=discord.Color.green()),
            view=None,
        )
        self.stop()

    @discord.ui.button(label="❌ Deny & Kick", style=discord.ButtonStyle.red)
    async def deny(self, interaction: discord.Interaction, button: discord.ui.Button):
        assert DB is not None
        row = await db_fetchone(
            "SELECT challenge_id, status FROM auth_challenges WHERE LOWER(username)=?",
            (self.username.lower(),),
        )
        if not row or row["challenge_id"] != self.challenge_id:
            await interaction.response.send_message("⚠ This challenge has expired or been replaced.", ephemeral=True)
            self.stop()
            return
        if row["status"] != "pending":
            await interaction.response.send_message(f"ℹ Challenge already {row['status']}.", ephemeral=True)
            self.stop()
            return

        await DB.execute(
            "UPDATE auth_challenges SET status='denied' WHERE LOWER(username)=? AND challenge_id=?",
            (self.username.lower(), self.challenge_id),
        )
        await DB.commit()

        # Fire webhook to Velocity to kick the player
        try:
            proxy_url = _env("PROXY_WEBHOOK_URL", "")
            if proxy_url:
                assert HTTP is not None
                payload = {"username": self.username, "challenge_id": self.challenge_id, "action": "deny"}
                sig_body = json.dumps(payload).encode()
                ts = str(int(time.time()))
                nonce = secrets.token_hex(16)
                body_hash = sha256_hex(sig_body)
                canon = f"{ts}.{nonce}.POST./proxy/release.{body_hash}"
                shared_secret = _env("API_SHARED_SECRET", "")
                sig = hmac_hex(shared_secret, canon)
                headers = {
                    "Content-Type": "application/json",
                    "X-Orbis-Ts": ts,
                    "X-Orbis-Nonce": nonce,
                    "X-Orbis-Sig": sig,
                }
                await HTTP.post(f"{proxy_url}/proxy/release", content=sig_body, headers=headers, timeout=5.0)
        except Exception as e:
            print(f"[Orbis] auth deny webhook failed for {self.username}: {e!r}")

        await interaction.response.edit_message(
            embed=discord.Embed(title="❌ Login Denied", description=f"**{self.username}** has been kicked.", color=discord.Color.red()),
            view=None,
        )
        self.stop()

@giveaway.command(name="start", description="Start a giveaway (staff)")
@app_commands.describe(channel="Channel to post the giveaway", duration="Duration like 10m, 2h", winners="Number of winners", prize="Prize text", required_role="Role required to enter (optional)", blocked_role="Role blocked from entering (optional)", min_account_age_days="Minimum account age in days (optional)")
async def giveaway_start(interaction: discord.Interaction, channel: discord.TextChannel, duration: str, winners: int, prize: str, required_role: discord.Role | None = None, blocked_role: discord.Role | None = None, min_account_age_days: int = 0):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await interaction.response.send_message(ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]), ephemeral=True)
        return
    await defer_ephemeral(interaction)

    try:
        seconds = parse_duration(duration)
    except Exception as e:
        await followup_ephemeral(interaction, str(e))
        return

    winners = max(1, min(int(winners), 20))
    ends_at = now_ts() + seconds

    embed = discord.Embed(title="🎁 Giveaway", description=prize, color=ui_color('giveaway'))
    embed.add_field(name="Winners", value=str(winners), inline=True)
    embed.add_field(name="Ends", value=f"<t:{ends_at}:R>", inline=True)
    embed.set_footer(text="Click Enter to join.")

    assert DB is not None
    cur = await DB.execute(
        "INSERT INTO giveaways (message_id, channel_id, guild_id, prize, winners, ends_at, created_by, status) VALUES (0,?,?,?,?,?,?, 'running')",
        (channel.id, GUILD_ID, prize, winners, ends_at, interaction.user.id),
    )
    await DB.commit()
    giveaway_id = cur.lastrowid

    # Store constraints (optional)
    req = required_role.id if required_role else None
    blk = blocked_role.id if blocked_role else None
    min_age = max(0, min(int(min_account_age_days or 0), 3650))
    with contextlib.suppress(Exception):
        await DB.execute(
            "UPDATE giveaways SET required_role_id=?, blocked_role_id=?, min_account_age_days=? WHERE id=?",
            (req, blk, min_age, giveaway_id),
        )
        await DB.commit()


    view = GiveawayView(giveaway_id)
    msg = await run_timeout(interaction, "Giveaway post", channel.send(embed=embed, view=view), 8.0)
    if msg is None:
        return

    await DB.execute("UPDATE giveaways SET message_id=? WHERE id=?", (msg.id, giveaway_id))
    await DB.commit()

    await audit(interaction.user.id, "giveaway_start", {"giveaway_id": giveaway_id, "channel": channel.id, "duration": duration, "winners": winners, "prize": prize}, True)
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway**", [f"**status:** {ui_code('started')}", f"**jump:** {msg.jump_url}"]))

@giveaway.command(name="end", description="End a giveaway early (staff)")
@app_commands.describe(message_id="Message ID of the giveaway post")
async def giveaway_end(interaction: discord.Interaction, message_id: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    try:
        mid = int(message_id)
    except Exception:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway**", [f"**error:** {ui_code('invalid message id')}"]))
        return

    await _finalize_giveaway(mid, forced_by=interaction.user.id)
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway**", [f"**status:** {ui_code('ended')}", f"**message_id:** {ui_code(mid)}"]))

@giveaway.command(name="reroll", description="Reroll winner(s) for a giveaway (admin)")
@app_commands.describe(message_id="Message ID of the giveaway post", slot="Winner slot to reroll (1 = first winner)")
async def giveaway_reroll(interaction: discord.Interaction, message_id: str, slot: int = 1):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway Reroll**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    try:
        mid = int(message_id)
    except Exception:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway Reroll**", [f"**error:** {ui_code('invalid message id')}"]))
        return

    assert DB is not None
    g = await db_fetchone(
        "SELECT id, channel_id, prize, winners, status, last_winners_json FROM giveaways WHERE message_id=?",
        (mid,),
    )
    if not g:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway Reroll**", [f"**error:** {ui_code('giveaway not found')}"]))
        return

    gid = int(g["id"])
    total_winners = max(1, min(int(g["winners"] or 1), 20))
    slot_idx = max(0, min(int(slot or 1) - 1, total_winners - 1))

    rows = await db_fetchall("SELECT discord_id FROM giveaway_entries WHERE giveaway_id=?", (gid,))
    participants = [int(r["discord_id"]) for r in rows]
    if not participants:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway Reroll**", [f"**error:** {ui_code('no entries')}"]))
        return

    prev: list[int] = []
    try:
        if g.get("last_winners_json"):
            prev = [int(x) for x in json.loads(g["last_winners_json"]) or []]
    except Exception:
        prev = []

    # If we don't have stored winners yet, treat this as an initial draw.
    if not prev:
        pool = participants[:]
        random.shuffle(pool)
        prev = pool[: min(total_winners, len(pool))]

    # Normalize size to total_winners (fill if needed).
    if len(prev) < total_winners:
        fill_pool = [p for p in participants if p not in set(prev)]
        random.shuffle(fill_pool)
        prev = prev + fill_pool[: max(0, total_winners - len(prev))]
    prev = prev[:total_winners]

    replace_slots = [slot_idx] if prev else [0]
    old = [prev[i] for i in replace_slots]
    keep = [prev[i] for i in range(len(prev)) if i not in replace_slots]

    # Prefer new winners not in any previous winners.
    exclude = set(prev)
    pool = [p for p in participants if p not in exclude]
    if len(pool) < len(replace_slots):
        # Next fallback: allow previously-replaced winners, but keep existing winners stable.
        pool = [p for p in participants if p not in set(keep)]
    if len(pool) < len(replace_slots):
        pool = participants[:]

    random.shuffle(pool)
    new_picks: list[int] = []
    for p in pool:
        if p in keep or p in new_picks:
            continue
        new_picks.append(p)
        if len(new_picks) >= len(replace_slots):
            break

    winners_new = prev[:]
    for idx, new_uid in zip(replace_slots, new_picks):
        winners_new[idx] = int(new_uid)
    winners_new = winners_new[:total_winners]

    await DB.execute("UPDATE giveaways SET last_winners_json=? WHERE id=?", (json.dumps(winners_new), gid))
    await DB.commit()

    # Announce in giveaway channel (public)
    ch = client.get_channel(int(g["channel_id"]))
    mapping = list(zip(old, winners_new[: len(old)]))
    if isinstance(ch, discord.TextChannel):
        if len(mapping) == 1:
            o, n = mapping[0]
            await ch.send(f"🎲 Reroll! **Prize:** {g['prize']}\nNew winner: <@{n}> (replaces <@{o}>)")
        else:
            pairs = ", ".join(f"<@{o}> → <@{n}>" for o, n in mapping)
            now_list = ", ".join(f"<@{uid}>" for uid in winners_new)
            await ch.send(f"🎲 Reroll! **Prize:** {g['prize']}\nReplaced: {pairs}\nWinners now: {now_list}")

    await audit(interaction.user.id, "giveaway_reroll", {"giveaway_id": gid, "message_id": mid, "prev": prev, "winners": winners_new}, True)

    # Ephemeral confirmation (compact)
    line_map = ", ".join(f"{ui_code(o)}→{ui_code(n)}" for o, n in mapping)
    lines = [
        f"**message_id:** {ui_code(mid)}",
        f"**rerolled:** {ui_code(len(mapping))} of {ui_code(total_winners)}",
        f"**replaced:** {line_map}",
        f"**winners_now:** " + ", ".join(f"<@{uid}>" for uid in winners_new),
    ]
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['giveaway']} **Giveaway Reroll**", lines))




async def _finalize_giveaway(message_id: int, forced_by: int | None = None) -> None:
    assert DB is not None
    g = await db_fetchone("SELECT id, channel_id, prize, winners, status FROM giveaways WHERE message_id=?", (message_id,))
    if not g or g["status"] != "running":
        return

    gid = int(g["id"])
    winners_n = int(g["winners"])
    channel_id = int(g["channel_id"])

    rows = await db_fetchall("SELECT discord_id FROM giveaway_entries WHERE giveaway_id=?", (gid,))
    participants = [int(r["discord_id"]) for r in rows]

    selected: list[int] = []
    if participants:
        random.shuffle(participants)
        selected = participants[: min(winners_n, len(participants))]

    await DB.execute("UPDATE giveaways SET status='ended', last_winners_json=? WHERE id=?", (json.dumps(selected), gid))
    await DB.commit()

    ch = client.get_channel(channel_id)
    if isinstance(ch, discord.TextChannel):
        txt = f"🎉 Giveaway ended! **Prize:** {g['prize']}\n"
        if selected:
            txt += "Winners: " + ", ".join(f"<@{uid}>" for uid in selected)
        else:
            txt += "No valid entries."
        await ch.send(txt)

    await log_to_channel(GIVEAWAY_LOG_CHANNEL_ID, f"🎉 Giveaway ended message_id={message_id} winners={selected} forced_by={forced_by}")

async def giveaway_watcher():
    while True:
        await asyncio.sleep(5)
        try:
            assert DB is not None
            now = now_ts()
            rows = await db_fetchall("SELECT message_id FROM giveaways WHERE status='running' AND ends_at <= ?", (now,))
            for r in rows:
                await _finalize_giveaway(int(r["message_id"]))
        except Exception:
            pass


# ============================================================
# Discord: Phase 5 — Premium Name Takeover Pipeline
# ============================================================

@premium.command(name="claim", description="Claim a Minecraft username as the legitimate premium owner")
@app_commands.describe(username="The Minecraft username you are claiming as the premium owner")
async def premium_claim(interaction: discord.Interaction, username: str):
    require_guild(interaction)
    await defer_ephemeral(interaction)

    assert DB is not None
    uname = username.strip()
    if not uname:
        await followup_ephemeral(interaction, ui_md_card(f"👑 **Premium Claim**", [f"**error:** {ui_code('username required')}"]))
        return

    # Verify Mojang account exists for this username
    result = await run_timeout(interaction, "Mojang lookup", mc_lookup_name(uname), 6.0)
    if result is None:
        return
    canon_name, premium_uuid, source = result
    if source == "timeout":
        await followup_ephemeral(interaction, ui_md_card(f"👑 **Premium Claim**", [f"**error:** {ui_code('mojang timeout — try again')}"]))
        return
    if not premium_uuid or source == "not_found":
        await followup_ephemeral(interaction, ui_md_card(f"👑 **Premium Claim**", [f"**error:** {ui_code('no premium account found for that name')}"]))
        return

    # Check if a cracked player is currently linked with this IGN
    existing = await db_fetchone(
        "SELECT uuid, discord_id, ign FROM access WHERE LOWER(ign)=? AND linked=1",
        (uname.lower(),),
    )

    old_discord_id: str | None = None
    if existing:
        # Check if the linked account is NOT the premium UUID (i.e. it's a cracked player)
        linked_uuid = normalize_uuid(existing["uuid"] or "")
        if linked_uuid == normalize_uuid(premium_uuid):
            await followup_ephemeral(
                interaction,
                ui_md_card(f"👑 **Premium Claim**", [f"**status:** {ui_code('already linked to premium uuid')} — no action needed"]),
            )
            return

        old_discord_id = str(existing["discord_id"]) if existing["discord_id"] else None
        # Unlink the cracked player: mark as contested
        await DB.execute(
            "UPDATE access SET linked=0, discord_id=NULL, survival_access=0, updated_at=? WHERE uuid=?",
            (utcnow().isoformat(), linked_uuid),
        )
        await DB.execute("DELETE FROM server_access WHERE uuid=?", (linked_uuid,))
        await DB.commit()

        # Notify the displaced cracked player via DM (best-effort)
        if old_discord_id:
            try:
                displaced_user = await client.fetch_user(int(old_discord_id))
                await displaced_user.send(
                    f"⚠️ **Your Minecraft username `{canon_name or uname}` has been claimed by the legitimate premium account owner.**\n"
                    f"Your Discord link for that username has been removed.\n"
                    f"Please use `/rename new_name:<your new name>` in the Orbis Discord to pick a new username before reconnecting.",
                )
            except Exception:
                pass  # DM may be closed; best-effort

    # Record the claim
    await DB.execute(
        "INSERT INTO premium_claims (username, premium_uuid, old_discord_id, claimed_at, status) VALUES (?,?,?,?,?)",
        (canon_name or uname, premium_uuid, old_discord_id, utcnow().isoformat(), "claimed"),
    )
    await DB.commit()

    await audit(
        interaction.user.id,
        "premium_claim",
        {"username": uname, "premium_uuid": premium_uuid, "old_discord_id": old_discord_id},
        True,
    )

    lines = [
        f"**username:** {ui_code(canon_name or uname)}",
        f"**premium_uuid:** {ui_code(premium_uuid)}",
        f"**status:** {ui_code('claimed')}",
    ]
    if old_discord_id:
        lines.append(f"**displaced:** {ui_code(old_discord_id)} (notified via DM)")
    await followup_ephemeral(interaction, ui_md_card(f"👑 **Premium Claim**", lines))


@tree.command(name="rename", description="Pick a new Minecraft username after being displaced by a premium claim", guild=discord.Object(id=GUILD_ID))
@app_commands.describe(new_name="Your new Minecraft username")
async def rename_cmd(interaction: discord.Interaction, new_name: str):
    require_guild(interaction)
    await defer_ephemeral(interaction)

    assert DB is not None
    nname = new_name.strip()
    if not nname:
        await followup_ephemeral(interaction, ui_md_card(f"✏️ **Rename**", [f"**error:** {ui_code('new_name required')}"]))
        return

    # Verify invoking user was displaced by a premium claim (their discord_id must appear in premium_claims)
    claim = await db_fetchone(
        "SELECT id, username, premium_uuid FROM premium_claims WHERE old_discord_id=? AND status='claimed'",
        (str(interaction.user.id),),
    )
    if not claim:
        await followup_ephemeral(
            interaction,
            ui_md_card(f"✏️ **Rename**", [f"**error:** {ui_code('no pending premium displacement for your account')}"]),
        )
        return

    old_name = claim["username"]

    # Validate the new name is not taken (Mojang API check)
    mojang_result = await run_timeout(interaction, "Mojang lookup", mc_lookup_name(nname), 6.0)
    if mojang_result is None:
        return
    _, mojang_uuid, mojang_source = mojang_result
    if mojang_uuid and mojang_source not in ("not_found",):
        await followup_ephemeral(
            interaction,
            ui_md_card(f"✏️ **Rename**", [f"**error:** {ui_code('that name belongs to a premium account — choose another')}"]),
        )
        return

    # Check DB: name not already linked to another player
    db_conflict = await db_fetchone(
        "SELECT uuid FROM access WHERE LOWER(ign)=? AND linked=1",
        (nname.lower(),),
    )
    if db_conflict:
        await followup_ephemeral(
            interaction,
            ui_md_card(f"✏️ **Rename**", [f"**error:** {ui_code('that name is already in use — choose another')}"]),
        )
        return

    # Find the player's existing access row (matched by old name before unlink)
    access_row = await db_fetchone(
        "SELECT uuid, ign FROM access WHERE LOWER(ign)=? AND linked=0",
        (old_name.lower(),),
    )
    old_uuid = access_row["uuid"] if access_row else None
    # Offline UUID for cracked players derived from name (matching Minecraft's OfflinePlayer convention)
    new_uuid = _offline_uuid(nname)

    now_iso = utcnow().isoformat()
    if old_uuid:
        # Update existing row: rename + re-link atomically
        await DB.execute(
            "UPDATE access SET ign=?, discord_id=?, linked=1, survival_access=1, identity_key=?, updated_at=? WHERE uuid=?",
            (nname, interaction.user.id, nname.lower(), now_iso, old_uuid),
        )
        target_uuid = old_uuid
    else:
        # No existing row found; create a fresh linked row with the new identity
        target_uuid = new_uuid
        await DB.execute(
            "INSERT OR REPLACE INTO access (uuid, ign, discord_id, linked, survival_access, identity_key, created_at, updated_at) VALUES (?,?,?,1,1,?,?,?)",
            (target_uuid, nname, interaction.user.id, nname.lower(), now_iso, now_iso),
        )

    # Restore server_access for survival
    await DB.execute(
        "INSERT INTO server_access (uuid, server, access, updated_at) VALUES (?,?,1,?) "
        "ON CONFLICT(uuid, server) DO UPDATE SET access=1, updated_at=excluded.updated_at",
        (target_uuid, "survival", now_ts()),
    )

    # Mark the claim as resolved
    await DB.execute(
        "UPDATE premium_claims SET status='resolved' WHERE id=?",
        (claim["id"],),
    )
    await DB.commit()

    # Queue rename_player action for Paper-side migration
    try:
        await enqueue_action(
            "paper",
            "rename_player",
            {
                "old_name": old_name,
                "new_name": nname,
                "old_uuid": old_uuid or "",
                "new_uuid": new_uuid,
            },
            created_by=interaction.user.id,
        )
    except Exception as e:
        print(f"[Orbis] rename_player action enqueue failed: {e!r}")

    await audit(
        interaction.user.id,
        "rename",
        {"old_name": old_name, "new_name": nname, "old_uuid": old_uuid, "new_uuid": new_uuid},
        True,
    )

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"✏️ **Rename**",
            [
                f"**old_name:** {ui_code(old_name)}",
                f"**new_name:** {ui_code(nname)}",
                f"**status:** {ui_code('renamed — re-link complete')}",
                f"**hint:** you can now reconnect to the server as {ui_code(nname)}",
            ],
        ),
    )


# ============================================================
# Discord: Orbis admin / server control
# ============================================================



@orbis.command(name="reset", description="Reset a player's link/access state (admin)")
@app_commands.describe(query="Minecraft username or UUID")
async def orbis_reset(interaction: discord.Interaction, query: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Reset Player**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    q = (query or "").strip()
    uuid = normalize_uuid(q) if is_uuid(q) else None
    ign = None
    if not uuid:
        tmp = await run_timeout(interaction, "Mojang lookup", mc_lookup_name(q), 6.0)
        if tmp is None:
            return
        ign, uuid, _ = tmp

    if not uuid:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Reset Player**", [f"**error:** {ui_code('player not found')}"]))
        return

    await reset_player(uuid)
    await audit(interaction.user.id, "reset", {"uuid": uuid, "query": query}, True)
    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['admin']} **Reset Player**",
            [f"**status:** {ui_code('reset')}", f"**query:** {ui_code(q)}", f"**mc:** {ui_code(ign or 'unknown')}", f"**uuid:** {ui_code(uuid)}"],
        ),
    )

@orbis.command(name="access_grant", description="Grant server access in DB (admin)")
@app_commands.describe(uuid="Player UUID", server="Target server (default: survival)")
async def orbis_access_grant(interaction: discord.Interaction, uuid: str, server: str = "survival"):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Grant**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    u = normalize_uuid(uuid)
    s = normalize_server(server)
    if not is_uuid(u) or not s:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Grant**", [f"**error:** {ui_code('invalid uuid or server')}"]))
        return

    await set_server_access(u, s, True)
    await audit(interaction.user.id, "access_grant", {"uuid": u, "server": s}, True)
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Grant**", [f"**uuid:** {ui_code(u)}", f"**server:** {ui_code(s)}", f"**status:** {ui_code('granted')}"]))

@orbis.command(name="access_revoke", description="Revoke server access in DB (admin)")
@app_commands.describe(uuid="Player UUID", server="Target server (default: survival)")
async def orbis_access_revoke(interaction: discord.Interaction, uuid: str, server: str = "survival"):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Revoke**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    u = normalize_uuid(uuid)
    s = normalize_server(server)
    if not is_uuid(u) or not s:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Revoke**", [f"**error:** {ui_code('invalid uuid or server')}"]))
        return

    await set_server_access(u, s, False)
    await audit(interaction.user.id, "access_revoke", {"uuid": u, "server": s}, True)
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Access Revoke**", [f"**uuid:** {ui_code(u)}", f"**server:** {ui_code(s)}", f"**status:** {ui_code('revoked')}"]))


@orbis.command(name="policy_get", description="Get a server's join policy (admin)")
@app_commands.describe(server="Server name")
async def orbis_policy_get(interaction: discord.Interaction, server: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy Get**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    s = normalize_server(server)
    if not s:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy Get**", [f"**error:** {ui_code('invalid server')}"]))
        return

    pol = await get_policy(s)
    lines = [
        f"**server:** {ui_code(s)}",
        f"**requires_link:** {ui_code(bool(pol.get('requires_link')))}",
        f"**requires_access:** {ui_code(bool(pol.get('requires_access')))}",
        f"**grant_on_link:** {ui_code(bool(pol.get('grant_on_link')))}",
        f"**maintenance:** {ui_code(bool(pol.get('maintenance')))}",
    ]
    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy Get**", lines))


@orbis.command(name="policy_set", description="Set a server's join policy (admin)")
@app_commands.describe(
    server="Server name",
    requires_link="Require Discord linking to join",
    requires_access="Require DB access entitlement to join",
    grant_on_link="Grant DB access entitlement upon successful link",
    maintenance="Enable maintenance mode (blocks normal joins)",
)
async def orbis_policy_set(interaction: discord.Interaction, server: str, requires_link: bool, requires_access: bool, grant_on_link: bool, maintenance: bool):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy Set**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    s = normalize_server(server)
    if not s:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy Set**", [f"**error:** {ui_code('invalid server')}"]))
        return

    await set_policy(s, requires_link, requires_access, grant_on_link, maintenance)
    await audit(interaction.user.id, "policy_set", {"server": s, "requires_link": requires_link, "requires_access": requires_access, "grant_on_link": grant_on_link, "maintenance": maintenance}, True)

    # Optional: when toggling maintenance, also harden Paper backends via agent (whitelist on/off).
    # This is best-effort and only meaningful if your server whitelist is curated for staff.
    if MAINTENANCE_WHITELIST_MODE and s not in ("proxy",):
        try:
            cmd = MAINTENANCE_WHITELIST_ON_CMD if maintenance else MAINTENANCE_WHITELIST_OFF_CMD
            await enqueue_action(s, "EXEC", {"command": cmd, "break_glass": False}, interaction.user.id)
        except Exception:
            pass

    # Auto-whitelist maintenance-authorized users (Discord admin role holders)
    if maintenance and ADMIN_AUTO_WHITELIST and MAINTENANCE_WHITELIST_MODE:
        with contextlib.suppress(Exception):
            await sync_admin_whitelist_for_server(s, created_by=interaction.user.id)

    await followup_ephemeral(
        interaction,
        ui_md_card(
            f"{UI_ICONS['admin']} **Policy Set**",
            [
                f"**server:** {ui_code(s)}",
                f"**requires_link:** {ui_code(bool(requires_link))}",
                f"**requires_access:** {ui_code(bool(requires_access))}",
                f"**grant_on_link:** {ui_code(bool(grant_on_link))}",
                f"**maintenance:** {ui_code(bool(maintenance))}",
            ],
        ),
    )


@orbis.command(name="policy_list", description="List join policies (admin)")
async def orbis_policy_list(interaction: discord.Interaction):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy List**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    assert DB is not None
    rows = await db_fetchall("SELECT server, requires_link, requires_access, grant_on_link, maintenance FROM server_policies ORDER BY server")
    if not rows:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy List**", [f"**result:** {ui_code('none')}"]))
        return

    lines: list[str] = []
    for r in rows:
        lines.append(
            f"**{pretty_server_name(r['server'])}**  "
            f"{ui_code('MAINT' if int(r['maintenance'] or 0) == 1 else 'LIVE')}  "
            f"link={ui_code(bool(int(r['requires_link'] or 0) == 1))}  "
            f"access={ui_code(bool(int(r['requires_access'] or 0) == 1))}  "
            f"grant_on_link={ui_code(bool(int(r['grant_on_link'] or 0) == 1))}"
        )

    await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Policy List**", lines))

@maintenance.command(name="mode", description="View or change maintenance mode (admin)")
@app_commands.describe(
    server="Server name (default: survival)",
    mode="status / on / off / toggle",
    reason="Optional note (logged)",
)
@app_commands.choices(mode=[
    app_commands.Choice(name="status", value="status"),
    app_commands.Choice(name="on", value="on"),
    app_commands.Choice(name="off", value="off"),
    app_commands.Choice(name="toggle", value="toggle"),
])
async def maintenance_mode_cmd(interaction: discord.Interaction, server: str = "survival", mode: app_commands.Choice[str] = None, reason: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['maint']} **Maintenance**", [f"**error:** {ui_code('no permission')}"]))
        return

    await defer_ephemeral(interaction)

    s = normalize_server(server)
    if not s:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['maint']} **Maintenance**", [f"**error:** {ui_code('invalid server')}"]))
        return

    m = (mode.value if mode else "status")
    try:
        pol_before = await get_policy(s)
        prev = bool(pol_before.get("maintenance"))
        pol_after = await maintenance_apply_mode(
            s,
            m,
            actor_discord_id=interaction.user.id,
            actor_uuid=None,
            reason=(reason or "").strip() or None,
            source="discord",
        )
        cur = bool(pol_after.get("maintenance"))

        lines = [
            f"**server:** {ui_code(s)}",
            f"**maintenance:** {ui_code(cur)}",
        ]
        if m != "status":
            lines.append(f"**prev:** {ui_code(prev)}")
        if reason and m != "status":
            lines.append(f"**reason:** {ui_code(truncate(reason, 240))}")

        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['maint']} **Maintenance Mode**", lines))
    except ValueError:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['maint']} **Maintenance**", [f"**error:** {ui_code('invalid mode')}"]))


@orbis.command(name="action_status", description="Check status of an action id (helper+)")
@app_commands.describe(id="Action id")
async def orbis_action_status(interaction: discord.Interaction, id: int):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Action Status**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    row = await get_action_row(int(id))
    if not row:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Action Status**", [f"**error:** {ui_code('not found')}", f"**id:** {ui_code(id)}"]))
        return

    await followup_ephemeral(
        interaction,
        ui_action_card(
            f"{UI_ICONS['admin']} **Action Status**",
            int(row["id"]),
            str(row["type"]),
            str(row["server"]),
            str(row["status"]),
            result=row.get("result_text"),
            error=row.get("last_error"),
            extra=[f"**attempts:** {ui_code(int(row.get('attempts') or 0))}"],
        ),
    )

@orbis.command(name="send", description="Send an online player to a server (proxy action)")
@app_commands.describe(player="Minecraft username (online)", server="Target server name (e.g. survival)")
async def orbis_send(interaction: discord.Interaction, player: str, server: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Send Player**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    target = normalize_server(server)
    if not target:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Send Player**", [f"**error:** {ui_code('invalid target server')}"]))
        return

    payload = {"player": player.strip(), "server": target}
    action_id = await run_timeout(interaction, "Enqueue SEND", enqueue_action("proxy", "SEND", payload, interaction.user.id), 3.0)
    if action_id is None:
        return

    await audit(interaction.user.id, "enqueue_send", {"id": int(action_id), **payload}, True)

    row = await wait_action_terminal(int(action_id), timeout_seconds=4.0)
    extra = [f"**player:** {ui_code(player.strip())}", f"**target:** {ui_code(target)}"]
    if row and row["status"] == "done":
        await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Complete**", int(action_id), "SEND", "proxy", "done", result=row.get("result"), extra=extra))
        return
    if row and row["status"] == "failed":
        err = truncate(row.get("last_error") or "unknown error", 600)
        await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Failed**", int(action_id), "SEND", "proxy", "failed", error=err, extra=extra))
        return

    await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Queued**", int(action_id), "SEND", "proxy", "queued", extra=extra, hint=f"Use {ui_code('/orbis action_status')} {ui_code(action_id)} for results."))

@orbis.command(name="kick", description="Kick an online player (proxy action)")
@app_commands.describe(player="Minecraft username (online)", reason="Kick reason")
async def orbis_kick(interaction: discord.Interaction, player: str, reason: str = "Removed by staff"):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Kick Player**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    payload = {"player": player.strip(), "reason": reason[:120]}
    action_id = await run_timeout(interaction, "Enqueue KICK", enqueue_action("proxy", "KICK", payload, interaction.user.id), 3.0)
    if action_id is None:
        return

    await audit(interaction.user.id, "enqueue_kick", {"id": int(action_id), **payload}, True)

    row = await wait_action_terminal(int(action_id), timeout_seconds=4.0)
    extra = [f"**player:** {ui_code(player.strip())}", f"**reason:** {ui_code(payload['reason'])}"]
    if row and row["status"] == "done":
        await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Complete**", int(action_id), "KICK", "proxy", "done", result=row.get("result"), extra=extra))
        return
    if row and row["status"] == "failed":
        err = truncate(row.get("last_error") or "unknown error", 600)
        await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Failed**", int(action_id), "KICK", "proxy", "failed", error=err, extra=extra))
        return

    await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Queued**", int(action_id), "KICK", "proxy", "queued", extra=extra, hint=f"Use {ui_code('/orbis action_status')} {ui_code(action_id)} for results."))

async def enqueue_and_report(
    interaction: discord.Interaction,
    server: str,
    typ: str,
    payload: dict[str, Any],
    audit_action: str,
    wait_seconds: float = 5.0,
) -> None:
    """Enqueue an action and report done/failed/queued as a compact card."""
    s = normalize_server(server)
    if not s:
        await followup_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Action**", [f"**error:** {ui_code('invalid server')}"]))
        return

    action_id = await run_timeout(
        interaction,
        f"Enqueue {typ}",
        enqueue_action(s, typ, payload, interaction.user.id),
        3.0,
    )
    if action_id is None:
        return

    await audit(interaction.user.id, audit_action, {"id": action_id, "server": s, "type": typ, **payload}, True)

    row = await wait_action_terminal(int(action_id), timeout_seconds=wait_seconds)
    if row and row["status"] == "done":
        await followup_ephemeral(
            interaction,
            ui_action_card(
                f"{UI_ICONS['admin']} **Action Complete**",
                int(action_id),
                typ,
                s,
                "done",
                result=row.get("result"),
                hint=f"Use {ui_code('/orbis action_status')} {ui_code(action_id)} for details.",
            ),
        )
        return
    if row and row["status"] == "failed":
        err = truncate(row.get("last_error") or "unknown error", 600)
        await followup_ephemeral(
            interaction,
            ui_action_card(
                f"{UI_ICONS['admin']} **Action Failed**",
                int(action_id),
                typ,
                s,
                "failed",
                error=err,
                hint=f"Use {ui_code('/orbis action_status')} {ui_code(action_id)} for details.",
            ),
        )
        return

    await followup_ephemeral(
        interaction,
        ui_action_card(
            f"{UI_ICONS['admin']} **Action Queued**",
            int(action_id),
            typ,
            s,
            "queued",
            hint=f"Use {ui_code('/orbis action_status')} {ui_code(action_id)} for results.",
        ),
    )

@macro.command(name="ban", description="Ban a player (admin, safe macro via paper agent)")
@app_commands.describe(server="Target backend server (default: survival)", query="Minecraft username or UUID", reason="Ban reason")
async def macro_ban(interaction: discord.Interaction, server: str = "survival", query: str = "", reason: str = "Banned"):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    name, _uuid = await resolve_player_query(interaction, query)
    if not name:
        await followup_ephemeral(interaction, "Player not found.")
        return

    r = sanitize_single_line(reason, 120) or "Banned"
    await enqueue_and_report(interaction, server, "BAN", {"player": name, "reason": r}, "macro_ban", wait_seconds=6.0)

@macro.command(name="unban", description="Unban a player (admin, safe macro via paper agent)")
@app_commands.describe(server="Target backend server (default: survival)", query="Minecraft username or UUID")
async def macro_unban(interaction: discord.Interaction, server: str = "survival", query: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    name, _uuid = await resolve_player_query(interaction, query)
    if not name:
        await followup_ephemeral(interaction, "Player not found.")
        return

    await enqueue_and_report(interaction, server, "UNBAN", {"player": name}, "macro_unban", wait_seconds=6.0)

@macro.command(name="whitelist_add", description="Whitelist add a player (admin, safe macro)")
@app_commands.describe(server="Target backend server (default: survival)", query="Minecraft username or UUID")
async def macro_whitelist_add(interaction: discord.Interaction, server: str = "survival", query: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    name, _uuid = await resolve_player_query(interaction, query)
    if not name:
        await followup_ephemeral(interaction, "Player not found.")
        return

    cmd = f"whitelist add {name}"
    await enqueue_and_report(interaction, server, "EXEC", {"command": cmd, "break_glass": False}, "macro_whitelist_add")

@macro.command(name="whitelist_remove", description="Whitelist remove a player (admin, safe macro)")
@app_commands.describe(server="Target backend server (default: survival)", query="Minecraft username or UUID")
async def macro_whitelist_remove(interaction: discord.Interaction, server: str = "survival", query: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    name, _uuid = await resolve_player_query(interaction, query)
    if not name:
        await followup_ephemeral(interaction, "Player not found.")
        return

    cmd = f"whitelist remove {name}"
    await enqueue_and_report(interaction, server, "EXEC", {"command": cmd, "break_glass": False}, "macro_whitelist_remove")

@macro.command(name="broadcast_proxy", description="Broadcast a message network-wide (proxy action, helper)")
@app_commands.describe(message="Message to broadcast")
async def macro_broadcast_proxy(interaction: discord.Interaction, message: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_helper(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    msg = sanitize_single_line(message, 180)
    if not msg:
        await followup_ephemeral(interaction, "Missing message.")
        return

    # Requires Velocity plugin support for BROADCAST; if unsupported, action will fail and you'll see it in /orbis action_status.
    await enqueue_and_report(interaction, "proxy", "BROADCAST", {"message": msg}, "macro_broadcast_proxy", wait_seconds=4.0)

@macro.command(name="broadcast_server", description="Broadcast a message on a server (admin, safe macro)")
@app_commands.describe(server="Target backend server (default: survival)", message="Message to broadcast")
async def macro_broadcast_server(interaction: discord.Interaction, server: str = "survival", message: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    msg = sanitize_single_line(message, 180)
    if not msg:
        await followup_ephemeral(interaction, "Missing message.")
        return

    cmd = f"say {msg}"
    await enqueue_and_report(interaction, server, "EXEC", {"command": cmd, "break_glass": False}, "macro_broadcast_server")

@macro.command(name="lp_group_add", description="LuckPerms: add group to a user (admin, safe macro)")
@app_commands.describe(server="Server that has LuckPerms installed (default: survival)", query="Minecraft username or UUID", group="Group to add")
async def macro_lp_group_add(interaction: discord.Interaction, server: str = "survival", query: str = "", group: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    g = validate_group(group)
    if not g:
        await followup_ephemeral(interaction, "Invalid group (use a-z0-9_-).")
        return

    name, uuid = await resolve_player_query(interaction, query)
    target = uuid if uuid else (name or "")
    if not target:
        await followup_ephemeral(interaction, "Player not found.")
        return

    cmd = f"lp user {target} parent add {g}"
    await enqueue_and_report(interaction, server, "EXEC", {"command": cmd, "break_glass": False}, "macro_lp_group_add")

@macro.command(name="lp_group_remove", description="LuckPerms: remove group from a user (admin, safe macro)")
@app_commands.describe(server="Server that has LuckPerms installed (default: survival)", query="Minecraft username or UUID", group="Group to remove")
async def macro_lp_group_remove(interaction: discord.Interaction, server: str = "survival", query: str = "", group: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    g = validate_group(group)
    if not g:
        await followup_ephemeral(interaction, "Invalid group (use a-z0-9_-).")
        return

    name, uuid = await resolve_player_query(interaction, query)
    target = uuid if uuid else (name or "")
    if not target:
        await followup_ephemeral(interaction, "Player not found.")
        return

    cmd = f"lp user {target} parent remove {g}"
    await enqueue_and_report(interaction, server, "EXEC", {"command": cmd, "break_glass": False}, "macro_lp_group_remove")

@macro.command(name="lp_prefix_set", description="LuckPerms: set user prefix (admin, safe macro)")
@app_commands.describe(server="Server that has LuckPerms installed (default: survival)", query="Minecraft username or UUID", prefix="Prefix (supports colors/gradients)")
async def macro_lp_prefix_set(interaction: discord.Interaction, server: str = "survival", query: str = "", prefix: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    name, uuid = await resolve_player_query(interaction, query)
    target = uuid if uuid else (name or "")
    if not target:
        await followup_ephemeral(interaction, "Player not found.")
        return

    pfx = escape_lp_quoted(prefix, 96)
    if not pfx:
        await followup_ephemeral(interaction, "Missing prefix.")
        return

    # Priority 100 is arbitrary; adjust if you use multiple prefix layers.
    cmd = f'lp user {target} meta setprefix 100 "{pfx}"'
    await enqueue_and_report(interaction, server, "EXEC", {"command": cmd, "break_glass": False}, "macro_lp_prefix_set")

@macro.command(name="lp_prefix_clear", description="LuckPerms: clear user prefix (admin, safe macro)")
@app_commands.describe(server="Server that has LuckPerms installed (default: survival)", query="Minecraft username or UUID")
async def macro_lp_prefix_clear(interaction: discord.Interaction, server: str = "survival", query: str = ""):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_admin(interaction.user):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Orbis**", [f"**error:** {ui_code('no permission')}"]))
        return
    await defer_ephemeral(interaction)

    name, uuid = await resolve_player_query(interaction, query)
    target = uuid if uuid else (name or "")
    if not target:
        await followup_ephemeral(interaction, "Player not found.")
        return

    cmd = f"lp user {target} meta clear"
    await enqueue_and_report(interaction, server, "EXEC", {"command": cmd, "break_glass": False}, "macro_lp_prefix_clear")


@orbis.command(name="exec", description="Execute a console command on a backend server (OWNER ONLY)")
@app_commands.describe(server="Target backend server (e.g. survival)", command="Exact console command to run")
async def orbis_exec(interaction: discord.Interaction, server: str, command: str):
    require_guild(interaction)
    if not isinstance(interaction.user, discord.Member) or not is_owner(interaction.user.id):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Exec**", [f"**error:** {ui_code('owner-only')}"]))
        return

    s = normalize_server(server)
    if not s:
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Exec**", [f"**error:** {ui_code('invalid server')}"]))
        return

    cmd = (command or "").strip()
    if not cmd:
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Exec**", [f"**error:** {ui_code('missing command')}"]))
        return

    # Footgun denylist (agents also protect, but deny early).
    deny = ("stop", "reload", "restart", "paper:reload", "minecraft:reload", "timings reset", "save-all flush")
    low = cmd.lower().strip()
    if low in deny or low.startswith(tuple(d + " " for d in deny)):
        await respond_ephemeral(interaction, ui_md_card(f"{UI_ICONS['admin']} **Exec**", [f"**error:** {ui_code('denied command')}", f"**command:** {ui_code(cmd)}"]))
        return

    await defer_ephemeral(interaction)

    payload = {"command": cmd, "break_glass": True, "actor": interaction.user.id}
    action_id = await run_timeout(interaction, "Enqueue EXEC", enqueue_action(s, "EXEC", payload, interaction.user.id), 3.0)
    if action_id is None:
        return

    await audit(interaction.user.id, "enqueue_exec", {"id": int(action_id), "server": s, "command": cmd, "break_glass": True}, True)

    row = await wait_action_terminal(int(action_id), timeout_seconds=6.0)
    extra = [f"**command:** {ui_code(cmd)}", f"**break_glass:** {ui_code(True)}"]
    if row and row["status"] == "done":
        await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Complete**", int(action_id), "EXEC", s, "done", result=row.get("result"), extra=extra))
        return
    if row and row["status"] == "failed":
        err = truncate(row.get("last_error") or "unknown error", 600)
        await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Failed**", int(action_id), "EXEC", s, "failed", error=err, extra=extra))
        return

    await followup_ephemeral(interaction, ui_action_card(f"{UI_ICONS['admin']} **Action Queued**", int(action_id), "EXEC", s, "queued", extra=extra, hint=f"Use {ui_code('/orbis action_status')} {ui_code(action_id)} for results."))

# ============================================================
# FastAPI service
# ============================================================

api = FastAPI(title="Orbis Cloud API", version="3")

@api.middleware("http")
async def security_middleware(request: Request, call_next):
    if random.random() < 0.01:
        with contextlib.suppress(Exception):
            await _prune_nonces()

    body = await request.body()

    # Public/no-auth endpoints
    if request.url.path == "/health":
        return await call_next(request)

    # Tebex uses its own signature header, not Orbis API signing
    if request.url.path.startswith("/tebex/webhook"):
        return await call_next(request)

    # Auth failures are expected (bad config, wrong secret, probing).
    # Return cleanly without spamming stack traces into logs.
    try:
        await require_auth(request, body)
    except HTTPException as e:
        return JSONResponse({"detail": str(e.detail)}, status_code=e.status_code)
    except Exception:
        return JSONResponse({"detail": "Unauthorized"}, status_code=401)

    # Per-keyId rate limiting (prevents stampedes and runaway loops)
    try:
        await enforce_rate_limits(request)
    except HTTPException as e:
        return JSONResponse({"detail": str(e.detail)}, status_code=e.status_code)

    request._body = body
    return await call_next(request)

@api.get("/health")
async def health():
    return {"ok": True, "ts": now_ts()}


@api.post("/api/auth/resolve")
async def auth_resolve(request: Request):
    """
    Phase 1 – Hybrid Auth: resolve a connecting username into an auth type.

    Returns:
      auth_type: "premium" | "cracked" | "bedrock" | "unknown"
      uuid:      Mojang UUID (if premium), null otherwise
      source:    How the decision was made (cache, mojang, db, prefix)
      migration_required: true when a previously-cracked DB record now resolves as
                          premium (Edge Case 12 – Premium Name Purchase After Cracked Link)
    """
    require_scope(request, "auth:resolve")
    body = await request.json()
    username = str(body.get("username", "")).strip()
    if not username:
        raise HTTPException(400, "username required")

    # Bedrock prefix check (Floodgate convention: names start with '.')
    bedrock_prefix = str(body.get("bedrock_prefix", "."))
    if username.startswith(bedrock_prefix):
        return {"auth_type": "bedrock", "uuid": None, "source": "prefix"}

    # Check if already known in the access table (linked players have a known auth type)
    assert DB is not None
    row = await db_fetchone(
        "SELECT uuid, linked FROM access WHERE LOWER(ign)=?",
        (username.lower(),),
    )

    # Check mc_cache for a prior Mojang lookup
    name_result, uuid_result, mc_source = await mc_lookup_name(username)

    if uuid_result and mc_source in ("cache", "mojang"):
        # Mojang returned a valid UUID => premium account.
        # Edge Case 12 – Migration alert: if this username has a DB record whose
        # offline UUID does not match the newly-discovered Mojang UUID, it was
        # previously treated as cracked.  Flag it so Velocity can trigger the
        # premium name-claim workflow and notify staff.
        migration_required = bool(
            row and row["uuid"] and row["uuid"].replace("-", "") != (uuid_result or "").replace("-", "")
        )
        if migration_required:
            logging.warning(
                "[Orbis] auth_resolve: username=%s previously cracked (uuid=%s) now resolves as premium (uuid=%s) — migration required",
                username,
                row["uuid"] if row else "none",
                uuid_result,
            )
        return {"auth_type": "premium", "uuid": uuid_result, "source": mc_source, "migration_required": migration_required}

    if mc_source == "not_found":
        # Mojang says no such premium account => cracked
        return {"auth_type": "cracked", "uuid": None, "source": "mojang", "migration_required": False}

    if mc_source in ("timeout", "error") or mc_source.startswith("http_"):
        # Mojang unreachable or errored. Check if we have a cached DB record.
        if row:
            # We have a prior record – use the cached auth type from mc_cache
            cached_row = await db_fetchone(
                "SELECT uuid, source FROM mc_cache WHERE key=?",
                (f"name:{username.lower()}",),
            )
            if cached_row and cached_row["uuid"]:
                return {"auth_type": "premium", "uuid": cached_row["uuid"], "source": "db_fallback", "migration_required": False}
            elif cached_row and cached_row["source"] == "not_found":
                return {"auth_type": "cracked", "uuid": None, "source": "db_fallback", "migration_required": False}

        # Fail closed: unknown player + Mojang unreachable = reject
        return {"auth_type": "unknown", "uuid": None, "source": mc_source, "migration_required": False}

    # Fallback: fail closed
    return {"auth_type": "unknown", "uuid": None, "source": mc_source or "unknown", "migration_required": False}


@api.post("/api/auth/challenge")
async def auth_challenge(request: Request):
    """
    Phase 3 – Discord 2FA Challenge: initiate a login approval challenge for a cracked player.

    Body: {username, ip_address, challenge_id}
    Returns: {ok, status, challenge_id}
    """
    require_scope(request, "auth:challenge")
    body = await request.json()
    username = str(body.get("username", "")).strip()
    ip_address = str(body.get("ip_address", "")).strip()
    challenge_id = str(body.get("challenge_id", "")).strip()

    if not username or not challenge_id:
        raise HTTPException(400, "username and challenge_id required")

    # Normalize the player IP for consistent storage and comparison
    player_ip = normalize_ip(ip_address) if ip_address else ""
    username_l = username.lower()

    # Look up the linked Discord account for this player
    assert DB is not None
    row = await db_fetchone(
        "SELECT uuid, discord_id, linked FROM access WHERE LOWER(ign)=? AND linked=1",
        (username_l,),
    )
    if not row or not row["discord_id"]:
        return {"ok": False, "status": "not_linked", "challenge_id": challenge_id}

    discord_id = int(row["discord_id"])

    # Rate limit: prevent challenge flooding per-IP and per-Discord account
    now_mono = time.monotonic()
    rate_keys = [f"ip:{player_ip}"] if player_ip else []
    rate_keys.append(f"discord:{discord_id}")
    for rk in rate_keys:
        last = _challenge_rate_limits.get(rk, 0.0)
        if now_mono - last <= AUTH_CHALLENGE_RATE_LIMIT_SECONDS:
            return {"ok": False, "status": "rate_limited", "challenge_id": challenge_id}
    for rk in rate_keys:
        _challenge_rate_limits[rk] = now_mono
    # Prune stale entries periodically (avoid unbounded growth)
    if len(_challenge_rate_limits) > 5000:
        cutoff_mono = now_mono - AUTH_CHALLENGE_RATE_LIMIT_SECONDS * 2
        stale = [k for k, v in _challenge_rate_limits.items() if v < cutoff_mono]
        for k in stale:
            _challenge_rate_limits.pop(k, None)

    # --- IP-session cache check (Phase 3, configurable TTL) ---
    if player_ip:
        cutoff = (utcnow() - timedelta(hours=IP_SESSION_CACHE_TTL_HOURS)).isoformat()
        session_row = await db_fetchone(
            "SELECT ip_address, approved_at, expires_at FROM auth_sessions "
            "WHERE LOWER(username)=? AND ip_address=? AND approved_at > ?",
            (username_l, player_ip, cutoff),
        )
        # Also check expires_at if the column exists (post-migration rows)
        if session_row:
            expires_at_str = session_row["expires_at"]
            if expires_at_str is None:
                return {"ok": True, "status": "auto_approved", "challenge_id": challenge_id}
            try:
                expires_at_dt = datetime.fromisoformat(expires_at_str)
                if expires_at_dt > utcnow():
                    return {"ok": True, "status": "auto_approved", "challenge_id": challenge_id}
            except (ValueError, TypeError):
                # Malformed expires_at — treat as not expired (approved_at cutoff already enforced above)
                return {"ok": True, "status": "auto_approved", "challenge_id": challenge_id}

    # Edge Case 13 – Concurrent session / orphan challenge mitigation:
    # Deny any existing pending challenge for this username before inserting the new one.
    # This prevents two players joining simultaneously as the same cracked username from
    # both ending up with active challenges — the most recent connection wins.
    await DB.execute(
        "UPDATE auth_challenges SET status='denied' WHERE LOWER(username)=? AND status='pending'",
        (username_l,),
    )

    # Store the pending challenge
    await DB.execute(
        "INSERT OR REPLACE INTO auth_challenges (username, challenge_id, ip_address, discord_id, created_at, status) VALUES (?,?,?,?,?,?)",
        (username_l, challenge_id, player_ip, discord_id, utcnow().isoformat(), "pending"),
    )
    await DB.commit()

    # Build the challenge embed and interactive view (shared by DM and fallback channel)
    view = AuthChallengeView(username, challenge_id, player_ip)
    embed = discord.Embed(
        title="🔐 Login Approval Required",
        description=f"**{username}** is trying to log in from IP `{player_ip}`.\n\nDid you authorize this login?",
        color=discord.Color.orange(),
    )
    embed.set_footer(text=f"Challenge: {challenge_id}")

    # Attempt to send Discord DM with interactive buttons.
    # Prefer guild member lookup (reliable DM context) over global fetch.
    dm_sent = False
    dm_error: str | None = None
    try:
        guild = client.get_guild(GUILD_ID) if GUILD_ID else None
        user = (guild.get_member(discord_id) if guild else None) or await client.fetch_user(discord_id)
        if user:
            await user.send(embed=embed, view=view)
            dm_sent = True
    except discord.NotFound:
        # Discord account deleted or disabled — cannot deliver 2FA challenge
        dm_error = "discord_account_unavailable"
        logging.warning("[Orbis] auth challenge: Discord account not found for %s (discord_id=%s)", username, discord_id)
        return {"ok": False, "status": "discord_account_unavailable", "challenge_id": challenge_id}
    except Exception as e:
        dm_error = repr(e)
        logging.warning("[Orbis] auth challenge DM failed for %s (discord_id=%s): %s", username, discord_id, dm_error)

    if dm_sent:
        return {"ok": True, "status": "challenge_sent", "challenge_id": challenge_id}

    # Edge Case 15 – DM Blocked / DMs Disabled fallback:
    # If the DM could not be delivered, post the challenge to the configured fallback
    # channel so the player's Discord account can still approve/deny the login.
    if AUTH_CHALLENGE_FALLBACK_CHANNEL_ID:
        try:
            fallback_ch = client.get_channel(AUTH_CHALLENGE_FALLBACK_CHANNEL_ID) or await client.fetch_channel(AUTH_CHALLENGE_FALLBACK_CHANNEL_ID)
            if fallback_ch is not None:
                # Tag the Discord user in the fallback message so they are notified
                fallback_embed = discord.Embed(
                    title="🔐 Login Approval Required (DM unavailable)",
                    description=(
                        f"<@{discord_id}> — your DMs appear to be disabled.\n\n"
                        f"**{username}** is trying to log in from IP `{player_ip}`.\n\n"
                        "Did you authorize this login? Use the buttons below."
                    ),
                    color=discord.Color.orange(),
                )
                fallback_embed.set_footer(text=f"Challenge: {challenge_id}")
                await fallback_ch.send(embed=fallback_embed, view=view)
                return {"ok": True, "status": "challenge_sent_fallback_channel", "challenge_id": challenge_id}
        except Exception as fe:
            logging.warning("[Orbis] auth challenge fallback channel send failed for %s: %s", username, repr(fe))

    return {"ok": False, "status": "dm_failed", "challenge_id": challenge_id, "dm_error": dm_error or "user_not_found"}


@api.get("/api/auth/challenge/status/{challenge_id}")
async def auth_challenge_status(request: Request, challenge_id: str):
    """
    Phase 3 – Discord 2FA Challenge: poll the status of an active login challenge.

    Returns: {ok, status, challenge_id, username}
    Status values: "pending", "approved", "denied", "not_found"
    """
    require_scope(request, "auth:challenge")
    if not challenge_id or not challenge_id.strip():
        raise HTTPException(400, "challenge_id required")
    assert DB is not None
    row = await db_fetchone(
        "SELECT username, status, ip_address FROM auth_challenges WHERE challenge_id=?",
        (challenge_id.strip(),),
    )
    if not row:
        return {"ok": False, "status": "not_found", "challenge_id": challenge_id}
    return {
        "ok": True,
        "status": row["status"],
        "challenge_id": challenge_id,
        "username": row["username"],
    }


@api.get("/access/{server}/{uuid}")
async def get_access(request: Request, server: str, uuid: str):
    require_scope(request, "access:read")
    require_server_binding(request, server)
    s = normalize_server(server)
    u = normalize_uuid(uuid)
    if not s or not is_uuid(u):
        raise HTTPException(400, "Invalid server or uuid")
    pol = await get_policy(s)
    base_allowed = await server_allowed(u, s)
    maint = bool(pol.get('maintenance'))
    maint_allowed = (await is_uuid_maintenance_allowed(u)) if maint else False
    allowed = bool(maint_allowed) if maint else bool(base_allowed)
    return {"uuid": u, "server": s, "allowed": allowed, "base_allowed": bool(base_allowed), "maintenance": maint, "maintenance_allowed": bool(maint_allowed), "requires_link": bool(pol.get('requires_link')), "requires_access": bool(pol.get('requires_access'))}

@api.post("/access/check")
async def post_access_check(request: Request):
    require_scope(request, "access:check")
    body = await request.json()
    s = normalize_server(str(body.get("server", "")))
    require_server_binding(request, s)
    u = normalize_uuid(str(body.get("uuid", "")))
    if not s or not is_uuid(u):
        raise HTTPException(400, "Invalid server or uuid")
    pol = await get_policy(s)
    base_allowed = await server_allowed(u, s)
    maint = bool(pol.get('maintenance'))
    maint_allowed = (await is_uuid_maintenance_allowed(u)) if maint else False
    allowed = bool(maint_allowed) if maint else bool(base_allowed)
    return {"uuid": u, "server": s, "allowed": allowed, "base_allowed": bool(base_allowed), "maintenance": maint, "maintenance_allowed": bool(maint_allowed), "requires_link": bool(pol.get('requires_link')), "requires_access": bool(pol.get('requires_access'))}

# Phase 6B: identity_key-based access lookup (mirrors /access/{server}/{uuid} but uses identity_key)
@api.get("/access/by-identity/{identity_key}/{server}")
async def get_access_by_identity(request: Request, identity_key: str, server: str):
    require_scope(request, "access:read")
    require_server_binding(request, server)
    s = normalize_server(server)
    ik = identity_key.strip().lower()
    if not s or not ik:
        raise HTTPException(400, "Invalid server or identity_key")
    assert DB is not None
    # Look up by identity_key to resolve uuid
    row = await db_fetchone("SELECT uuid FROM access WHERE identity_key=?", (ik,))
    if row:
        u = normalize_uuid(row["uuid"])
        pol = await get_policy(s)
        base_allowed = await server_allowed(u, s)
        maint = bool(pol.get('maintenance'))
        maint_allowed = (await is_uuid_maintenance_allowed(u)) if maint else False
        allowed = bool(maint_allowed) if maint else bool(base_allowed)
        return {"identity_key": ik, "uuid": u, "server": s, "allowed": allowed, "base_allowed": bool(base_allowed), "maintenance": maint, "maintenance_allowed": bool(maint_allowed), "requires_link": bool(pol.get('requires_link')), "requires_access": bool(pol.get('requires_access'))}
    # Not found
    pol = await get_policy(s)
    return {"identity_key": ik, "uuid": None, "server": s, "allowed": False, "base_allowed": False, "maintenance": bool(pol.get('maintenance')), "maintenance_allowed": False, "requires_link": bool(pol.get('requires_link')), "requires_access": bool(pol.get('requires_access'))}

# Legacy endpoint (Velocity default)
@api.get("/access/survival/{uuid}")
async def get_survival_access(request: Request, uuid: str):
    require_scope(request, "access:read")
    require_server_binding(request, "survival")
    u = normalize_uuid(uuid)
    pol = await get_policy('survival')
    base_allowed = await server_allowed(u, 'survival')
    maint = bool(pol.get('maintenance'))
    maint_allowed = (await is_uuid_maintenance_allowed(u)) if maint else False
    allowed = bool(maint_allowed) if maint else bool(base_allowed)
    return {"uuid": u, "survival_access": allowed, "base_allowed": bool(base_allowed), "maintenance": maint, "maintenance_allowed": bool(maint_allowed)}


@api.post("/maintenance/mode")
async def maintenance_mode_api(request: Request):
    """
    Two-way maintenance control endpoint (signed).
    Intended callers:
      - Velocity proxy (/maintenance in-game)
      - other trusted clients with API_SHARED_SECRET
    """
    require_scope(request, "maintenance:write")
    body = await request.json()
    s = normalize_server(str(body.get("server", "")))
    require_server_binding(request, s)
    mode = str(body.get("mode", "status")).strip().lower()
    actor_uuid = str(body.get("actor_uuid") or body.get("uuid") or "").strip()
    reason = str(body.get("reason") or "").strip()

    if not s:
        raise HTTPException(400, "Invalid server")
    if actor_uuid and not is_uuid(actor_uuid):
        # tolerate empty/invalid; don't fail closed for UX
        actor_uuid = ""

    try:
        pol = await maintenance_apply_mode(
            s,
            mode,
            actor_discord_id=None,
            actor_uuid=(actor_uuid or None),
            reason=(reason or None),
            source="api",
        )
    except ValueError:
        raise HTTPException(400, "Invalid mode")

    return {
        "server": s,
        "maintenance": bool(pol.get("maintenance")),
        "requires_link": bool(pol.get("requires_link")),
        "requires_access": bool(pol.get("requires_access")),
        "grant_on_link": bool(pol.get("grant_on_link")),
    }



@api.post("/agent/heartbeat")
async def agent_heartbeat(request: Request):
    """Optional Paper Agent heartbeat (feature-detected by agent; safe to ignore)."""
    require_scope(request, "agent:heartbeat")
    body = await request.json()
    s = normalize_server(str(body.get("server", "")))
    require_server_binding(request, s)
    ts = int(body.get("ts") or now_ts())
    version = str(body.get("version") or "").strip()
    caps = body.get("capabilities") or []
    metrics = body.get("metrics") or {}

    if not s:
        raise HTTPException(400, "Invalid server")

    ip = request.client.host if request.client else None
    mark_server_seen(s, ip)

    # If the agent provided metrics, reflect them into the in-memory status view too.
    if isinstance(metrics, dict):
        # normalize a few fields if present
        online = metrics.get("players_online") or metrics.get("online")
        maxp = metrics.get("players_max") or metrics.get("max")
        tps = metrics.get("tps")
        mspt = metrics.get("mspt")
        ver = metrics.get("server_version") or metrics.get("ver") or ""
        try:
            SERVER_METRICS[s] = {
                "ts": now_ts(),
                "online": int(online) if online is not None else None,
                "max": int(maxp) if maxp is not None else None,
                "tps": float(tps) if tps is not None else None,
                "mspt": float(mspt) if mspt is not None else None,
                "ver": str(ver)[:120],
            }
        except Exception:
            pass

    if DB is not None:
        with contextlib.suppress(Exception):
            await db_upsert_server_heartbeat(
                s,
                ip,
                {
                    "kind": "agent",
                    "agent_version": version[:64],
                    "agent_caps": list(caps) if isinstance(caps, list) else [],
                    "agent_metrics": metrics if isinstance(metrics, dict) else {},
                    "agent_ts": ts,
                },
                force=True,
            )

    return {"ok": True}


@api.post("/linkcode/create")
async def post_linkcode_create(request: Request):
    require_scope(request, "linkcode:create")
    body = await request.json()
    uuid = normalize_uuid(str(body.get("uuid", "")))
    ign = body.get("ign")
    if not is_uuid(uuid):
        raise HTTPException(400, "Invalid uuid")
    try:
        code = await create_link_code(uuid, ign)
    except RelinkBlockedError:
        # Edge Case 9: UUID already linked — proxy should inform the player to /unlink first
        raise HTTPException(409, "already_linked")
    return {"uuid": uuid, "code": code, "expires_in_seconds": 600}

@api.get("/linkcode/status/{uuid}")
async def get_link_status(request: Request, uuid: str):
    require_scope(request, "linkcode:status")
    return await linked_status(uuid)

@api.get("/actions/poll/{server}")
async def actions_poll(request: Request, server: str, limit: int = ACTION_POLL_DEFAULT_LIMIT):
    require_scope(request, "actions:poll")
    require_server_binding(request, server)
    server = server.strip().lower()
    limit = max(1, min(int(limit), 50))

    ip = request.client.host if request.client else None
    mark_server_seen(server, ip)
    update_server_metrics(server, request.headers)
    # Persist a low-frequency heartbeat so /status survives bot restarts.
    if DB is not None:
        with contextlib.suppress(Exception):
            await db_upsert_server_heartbeat(server, ip, {"kind": "poll", "metrics": SERVER_METRICS.get(server) or {}}, force=False)

    if server == "proxy":
        raw = (request.headers.get("x-orbis-servers") or request.query_params.get("servers") or "").strip()
        if raw:
            for part in raw.split(","):
                s = part.strip().lower()
                if s:
                    PROXY_REPORTED_SERVERS.add(s)


    actions = await lease_actions(server, leased_by=server, limit=limit)
    return {"server": server, "actions": actions}

@api.post("/actions/ack")
async def actions_ack(request: Request):
    require_scope(request, "actions:ack")
    body = await request.json()
    action_id = int(body.get("id", 0))
    ok = bool(body.get("ok", False))
    err = body.get("error")
    res = body.get("result")
    trace_id = str(body.get("trace_id") or "").strip()
    if not action_id:
        raise HTTPException(400, "Missing id")

    # Enforce server-bound keys: only allow ACK for allowed servers.
    row = await db_fetchone("SELECT server FROM actions WHERE id=?", (action_id,))
    if not row:
        raise HTTPException(404, "Unknown id")
    require_server_binding(request, str(row["server"]))

    final_result = truncate(str(res), 1000) if res else None
    if trace_id:
        prefix = f"trace_id={trace_id}"
        final_result = f"{prefix} | {final_result}" if final_result else prefix

    await ack_action(
        action_id,
        ok=ok,
        error=truncate(str(err), 500) if err else None,
        result=final_result,
    )
    return {"ok": True, "trace_id": trace_id or None}



async def tebex_policy_update(input_data: dict[str, Any], actor: str, reason: str, ticket_id: str | None) -> dict[str, Any]:
    async with TEBEX_POLICY_LOCK:
        now = now_ts()
        prev = dict(TEBEX_POLICY_STATE)
        cooldown_seconds = int(prev.get("cooldown_seconds") or TEBEX_POLICY_COOLDOWN_SECONDS)
        updated_at = int(prev.get("updated_at") or 0)
        if updated_at and now < (updated_at + cooldown_seconds):
            raise HTTPException(409, f"Cooldown active ({updated_at + cooldown_seconds - now}s remaining)")

        merged = dict(prev)
        for key in ("webhook_mode", "strict_uuid_required", "replay_lock_behavior", "cooldown_seconds"):
            if key in input_data:
                merged[key] = input_data[key]
        next_policy = _normalize_tebex_policy(merged)
        next_policy["updated_at"] = now
        next_policy["updated_by"] = actor

        TEBEX_POLICY_STATE.clear()
        TEBEX_POLICY_STATE.update(next_policy)
        TEBEX_POLICY_LAST_GOOD.clear()
        TEBEX_POLICY_LAST_GOOD.update(next_policy)
        _persist_tebex_policy(TEBEX_POLICY_STATE, TEBEX_POLICY_LAST_GOOD)

        details = {
            "reason": reason,
            "ticket_id": ticket_id,
            "operator": actor,
            "previous_hash": _policy_value_hash(prev),
            "new_hash": _policy_value_hash(next_policy),
            "previous": prev,
            "current": next_policy,
        }
        await audit(None, "tebex_policy_update", details, True)
        return dict(next_policy)


async def tebex_policy_rollback(actor: str, reason: str, ticket_id: str | None) -> dict[str, Any]:
    async with TEBEX_POLICY_LOCK:
        now = now_ts()
        prev = dict(TEBEX_POLICY_STATE)
        target = _normalize_tebex_policy(dict(TEBEX_POLICY_LAST_GOOD))
        target["updated_at"] = now
        target["updated_by"] = actor
        TEBEX_POLICY_STATE.clear()
        TEBEX_POLICY_STATE.update(target)
        _persist_tebex_policy(TEBEX_POLICY_STATE, TEBEX_POLICY_LAST_GOOD)

        details = {
            "reason": reason,
            "ticket_id": ticket_id,
            "operator": actor,
            "previous_hash": _policy_value_hash(prev),
            "new_hash": _policy_value_hash(target),
            "previous": prev,
            "current": target,
        }
        await audit(None, "tebex_policy_rollback", details, True)
        return dict(target)


@api.get("/config/tebex/policy")
async def tebex_policy_get(request: Request):
    require_scope(request, "config:tebex:read")
    return {"policy": get_tebex_policy(), "hash": _policy_value_hash(get_tebex_policy())}


@api.post("/config/tebex/policy")
async def tebex_policy_set(request: Request):
    require_scope(request, "config:tebex:write")
    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(400, "Bad JSON")
    reason = str(body.get("reason") or "").strip()
    ticket_id = str(body.get("ticket_id") or "").strip() or None
    operator = str(body.get("operator") or "storefront").strip()[:120]
    if not reason:
        raise HTTPException(400, "Missing reason")
    policy_patch = body.get("policy") if isinstance(body.get("policy"), dict) else {}
    updated = await tebex_policy_update(policy_patch, operator, reason, ticket_id)
    return {"ok": True, "policy": updated, "hash": _policy_value_hash(updated)}


@api.post("/config/tebex/policy/rollback")
async def tebex_policy_rollback_api(request: Request):
    require_scope(request, "config:tebex:write")
    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(400, "Bad JSON")
    reason = str(body.get("reason") or "").strip()
    ticket_id = str(body.get("ticket_id") or "").strip() or None
    operator = str(body.get("operator") or "storefront").strip()[:120]
    if not reason:
        raise HTTPException(400, "Missing reason")
    policy = await tebex_policy_rollback(operator, reason, ticket_id)
    return {"ok": True, "policy": policy, "hash": _policy_value_hash(policy)}

@api.post("/tebex/webhook")
async def tebex_webhook(request: Request):
    """
    Tebex Webhooks.

    Security:
      - optional IP allowlist (TEBEX_IP_ENFORCE=true)
      - signature validation (X-Signature preferred; X-Tebex-Signature fallback)
      - idempotency via tebex_events.id
    """
    if not TEBEX_WEBHOOK_SECRET:
        raise HTTPException(404, "Not configured")

    body = await request.body()

    policy = get_tebex_policy()
    if str(policy.get("webhook_mode") or "enabled") != "enabled":
        raise HTTPException(503, "Webhook intake is paused by policy")

    if TEBEX_IP_ENFORCE:
        ip = ""
        xff = (request.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
        if xff:
            ip = xff
        elif request.client:
            ip = request.client.host or ""
        if ip not in TEBEX_ALLOWED_IPS:
            # Tebex recommends a 404 for non-matching sender IPs
            raise HTTPException(404, "Not found")

    if not tebex_verify_signature(dict(request.headers), body):
        raise HTTPException(401, "Bad signature")

    try:
        payload = json.loads(body.decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("payload not object")
    except Exception:
        raise HTTPException(400, "Bad JSON")

    event_id = str(payload.get("id") or "").strip()
    event_type = str(payload.get("type") or "").strip()
    if not event_id or not event_type:
        raise HTTPException(400, "Bad payload")

    raw_json = truncate(body.decode("utf-8", errors="ignore"), 20000)
    inserted = await tebex_event_try_insert(event_id, event_type, raw_json)
    if not inserted:
        replay_behavior = str(policy.get("replay_lock_behavior") or "enforce")
        await audit(None, "tebex_replay", {"id": event_id, "type": event_type, "behavior": replay_behavior}, replay_behavior != "enforce")
        if replay_behavior == "enforce":
            raise HTTPException(409, "Replay locked")
        return {"ok": True, "duplicate": True, "replay": "logged"}

    # Validation handshake: respond with {"id": "<webhook id>"}
    if event_type == "validation.webhook":
        await tebex_event_update(event_id, "validated", "validation.webhook")
        return {"id": event_id}

    # Process asynchronously; always reply 2XX fast (Tebex retries on non-2XX).
    asyncio.create_task(process_tebex_event(event_id, payload))
    await audit(None, "tebex_webhook", {"id": event_id, "type": event_type}, True)
    return {"ok": True}






# ============================================================
# Social + Presence + Rewards API (signed)
# ============================================================

def _now() -> int:
    return int(time.time())

def social_enabled() -> bool:
    return bool(SOCIAL_CFG.get("social", {}).get("enable", True))

def party_max_size() -> int:
    v = SOCIAL_CFG.get("social", {}).get("party_max_size", SOCIAL_DEFAULT_PARTY_MAX)
    try:
        return max(2, min(32, int(v)))
    except Exception:
        return SOCIAL_DEFAULT_PARTY_MAX

def rewards_enabled() -> bool:
    return bool(SOCIAL_CFG.get("rewards", {}).get("enable", True))

def _reward_period_key(period: str) -> str:
    now = datetime.now(timezone.utc)
    p = (period or "").lower().strip()
    if p == "weekly":
        y, w, _ = now.isocalendar()
        return f"{y:04d}-W{w:02d}"
    if p == "monthly":
        return f"{now.year:04d}-{now.month:02d}"
    # default daily
    return f"{now.year:04d}-{now.month:02d}-{now.day:02d}"

async def presence_set(uuid: str, ign: str | None, server: str | None, state: str) -> None:
    assert DB is not None
    await DB.execute(
        """INSERT INTO presence(uuid, ign, server, state, updated_at)
             VALUES(?,?,?,?,?)
             ON CONFLICT(uuid) DO UPDATE SET ign=excluded.ign, server=excluded.server, state=excluded.state, updated_at=excluded.updated_at""",
        (uuid, (ign or None), (server or None), state, _now()),
    )
    await DB.commit()

async def friends_are(uuid_a: str, uuid_b: str) -> bool:
    assert DB is not None
    r = await db_fetchone("SELECT 1 FROM friends WHERE uuid=? AND friend_uuid=? LIMIT 1", (uuid_a, uuid_b))
    return bool(r)

async def is_blocked(uuid_a: str, uuid_b: str) -> bool:
    assert DB is not None
    r = await db_fetchone("""SELECT 1 FROM friend_blocks
                           WHERE (uuid=? AND blocked_uuid=?)
                              OR (uuid=? AND blocked_uuid=?)
                           LIMIT 1""", (uuid_a, uuid_b, uuid_b, uuid_a))
    return bool(r)

async def friend_request_create(from_uuid: str, to_uuid: str) -> tuple[bool, str]:
    if from_uuid == to_uuid:
        return False, "same uuid"
    if await is_blocked(from_uuid, to_uuid):
        return False, "blocked"
    if await friends_are(from_uuid, to_uuid):
        return True, "already_friends"

    assert DB is not None
    now = _now()

    # Auto-accept if the opposite request exists
    opp = await db_fetchone("SELECT 1 FROM friend_requests WHERE from_uuid=? AND to_uuid=?",
                            (to_uuid, from_uuid))
    if opp:
        await DB.execute("DELETE FROM friend_requests WHERE from_uuid=? AND to_uuid=?", (to_uuid, from_uuid))
        await DB.execute("INSERT OR IGNORE INTO friends(uuid, friend_uuid, created_at) VALUES (?,?,?)", (from_uuid, to_uuid, now))
        await DB.execute("INSERT OR IGNORE INTO friends(uuid, friend_uuid, created_at) VALUES (?,?,?)", (to_uuid, from_uuid, now))
        await DB.commit()
        return True, "accepted"

    await DB.execute("INSERT OR REPLACE INTO friend_requests(from_uuid,to_uuid,created_at) VALUES (?,?,?)",
                     (from_uuid, to_uuid, now))
    await DB.commit()
    return True, "requested"

async def friend_request_respond(to_uuid: str, from_uuid: str, accept: bool) -> tuple[bool, str]:
    assert DB is not None
    row = await db_fetchone("SELECT 1 FROM friend_requests WHERE from_uuid=? AND to_uuid=?",
                            (from_uuid, to_uuid))
    if not row:
        return False, "no_request"

    await DB.execute("DELETE FROM friend_requests WHERE from_uuid=? AND to_uuid=?", (from_uuid, to_uuid))

    if accept:
        if await is_blocked(from_uuid, to_uuid):
            await DB.commit()
            return False, "blocked"
        now = _now()
        await DB.execute("INSERT OR IGNORE INTO friends(uuid, friend_uuid, created_at) VALUES (?,?,?)", (from_uuid, to_uuid, now))
        await DB.execute("INSERT OR IGNORE INTO friends(uuid, friend_uuid, created_at) VALUES (?,?,?)", (to_uuid, from_uuid, now))
        await DB.commit()
        return True, "accepted"

    await DB.commit()
    return True, "denied"

async def friend_block_set(uuid: str, target_uuid: str, block: bool) -> tuple[bool, str]:
    if uuid == target_uuid:
        return False, "same uuid"
    assert DB is not None
    now = _now()
    if block:
        await DB.execute("INSERT OR REPLACE INTO friend_blocks(uuid, blocked_uuid, created_at) VALUES (?,?,?)",
                         (uuid, target_uuid, now))
        # Remove relationships/requests both ways
        await DB.execute("DELETE FROM friends WHERE (uuid=? AND friend_uuid=?) OR (uuid=? AND friend_uuid=?)",
                         (uuid, target_uuid, target_uuid, uuid))
        await DB.execute("DELETE FROM friend_requests WHERE (from_uuid=? AND to_uuid=?) OR (from_uuid=? AND to_uuid=?)",
                         (uuid, target_uuid, target_uuid, uuid))
        await DB.commit()
        return True, "blocked"

    await DB.execute("DELETE FROM friend_blocks WHERE uuid=? AND blocked_uuid=?", (uuid, target_uuid))
    await DB.commit()
    return True, "unblocked"

async def friend_remove(uuid: str, target_uuid: str) -> tuple[bool, str]:
    if uuid == target_uuid:
        return False, "same uuid"
    assert DB is not None
    await DB.execute("DELETE FROM friends WHERE (uuid=? AND friend_uuid=?) OR (uuid=? AND friend_uuid=?)",
                     (uuid, target_uuid, target_uuid, uuid))
    await DB.execute("DELETE FROM friend_requests WHERE (from_uuid=? AND to_uuid=?) OR (from_uuid=? AND to_uuid=?)",
                     (uuid, target_uuid, target_uuid, uuid))
    await DB.commit()
    return True, "removed"

async def friends_list(uuid: str) -> list[dict[str, Any]]:
    assert DB is not None
    rows = await db_fetchall("""SELECT f.friend_uuid AS uuid,
                                      COALESCE(p.ign, a.ign) AS ign,
                                      COALESCE(p.state, 'offline') AS state,
                                      COALESCE(p.server, '') AS server,
                                      p.updated_at AS seen
                               FROM friends f
                               LEFT JOIN presence p ON p.uuid=f.friend_uuid
                               LEFT JOIN access a ON a.uuid=f.friend_uuid
                               WHERE f.uuid=?
                               ORDER BY (p.state='online') DESC, seen DESC""", (uuid,))
    out: list[dict[str, Any]] = []
    for r in rows:
        out.append({
            "uuid": r["uuid"],
            "ign": r["ign"] or "",
            "online": (r["state"] == "online"),
            "server": (r["server"] or ""),
            "last_seen": int(r["seen"] or 0),
        })
    return out

async def friend_requests_incoming(uuid: str) -> list[dict[str, Any]]:
    assert DB is not None
    rows = await db_fetchall("""SELECT fr.from_uuid AS uuid,
                                      COALESCE(p.ign, a.ign) AS ign,
                                      fr.created_at AS created_at
                               FROM friend_requests fr
                               LEFT JOIN presence p ON p.uuid=fr.from_uuid
                               LEFT JOIN access a ON a.uuid=fr.from_uuid
                               WHERE fr.to_uuid=?
                               ORDER BY fr.created_at DESC""", (uuid,))
    return [{"uuid": r["uuid"], "ign": r["ign"] or "", "created_at": int(r["created_at"])} for r in rows]

async def party_of(uuid: str) -> tuple[str | None, str | None]:
    assert DB is not None
    r = await db_fetchone("SELECT party_id, role FROM party_members WHERE uuid=? LIMIT 1", (uuid,))
    if not r:
        return None, None
    return str(r["party_id"]), str(r["role"])

async def party_state_for(uuid: str) -> dict[str, Any]:
    pid, _ = await party_of(uuid)
    if not pid:
        return {"in_party": False}

    assert DB is not None
    p = await db_fetchone("SELECT party_id, leader_uuid, created_at, updated_at FROM parties WHERE party_id=? LIMIT 1", (pid,))
    if not p:
        return {"in_party": False}

    members = await db_fetchall("""SELECT pm.uuid AS uuid, pm.role AS role, pm.joined_at AS joined_at,
                                           COALESCE(pr.state, 'offline') AS state, COALESCE(pr.server,'') AS server,
                                           COALESCE(pr.ign, a.ign) AS ign
                                    FROM party_members pm
                                    LEFT JOIN presence pr ON pr.uuid=pm.uuid
                                    LEFT JOIN access a ON a.uuid=pm.uuid
                                    WHERE pm.party_id=?
                                    ORDER BY (pm.role='leader') DESC, pm.joined_at ASC""", (pid,))
    m_out = []
    for r in members:
        m_out.append({
            "uuid": r["uuid"],
            "ign": r["ign"] or "",
            "role": r["role"],
            "online": (r["state"] == "online"),
            "server": r["server"] or "",
            "joined_at": int(r["joined_at"]),
        })

    invites = await db_fetchall("""SELECT invitee_uuid, created_at FROM party_invites WHERE party_id=? ORDER BY created_at DESC""", (pid,))
    return {
        "in_party": True,
        "party_id": pid,
        "leader_uuid": p["leader_uuid"],
        "members": m_out,
        "invites": [{"uuid": r["invitee_uuid"], "created_at": int(r["created_at"])} for r in invites],
        "updated_at": int(p["updated_at"]),
    }

async def party_invites_for(invitee_uuid: str) -> list[dict[str, Any]]:
    assert DB is not None
    rows = await db_fetchall("""SELECT pi.party_id AS party_id,
                                      p.leader_uuid AS leader_uuid,
                                      COALESCE(pr.ign, a.ign) AS leader_ign,
                                      pi.created_at AS created_at
                               FROM party_invites pi
                               JOIN parties p ON p.party_id = pi.party_id
                               LEFT JOIN presence pr ON pr.uuid=p.leader_uuid
                               LEFT JOIN access a ON a.uuid=p.leader_uuid
                               WHERE pi.invitee_uuid=?
                               ORDER BY pi.created_at DESC""", (invitee_uuid,))
    out = []
    for r in rows:
        out.append({
            "party_id": r["party_id"],
            "leader_uuid": r["leader_uuid"],
            "leader_ign": r["leader_ign"] or "",
            "created_at": int(r["created_at"]),
        })
    return out

async def party_create(uuid: str) -> dict[str, Any]:
    pid, _ = await party_of(uuid)
    if pid:
        return await party_state_for(uuid)

    assert DB is not None
    now = _now()
    pid = secrets.token_hex(6)  # 12 chars
    await DB.execute("INSERT INTO parties(party_id, leader_uuid, created_at, updated_at) VALUES (?,?,?,?)",
                     (pid, uuid, now, now))
    await DB.execute("INSERT INTO party_members(party_id, uuid, role, joined_at) VALUES (?,?,?,?)",
                     (pid, uuid, "leader", now))
    await DB.commit()
    return await party_state_for(uuid)

async def party_invite(inviter_uuid: str, invitee_uuid: str) -> tuple[bool, str]:
    if inviter_uuid == invitee_uuid:
        return False, "same uuid"
    if await is_blocked(inviter_uuid, invitee_uuid):
        return False, "blocked"

    pid, role = await party_of(inviter_uuid)
    if not pid:
        return False, "not_in_party"

    if role != "leader":
        return False, "not_leader"

    # Max size
    assert DB is not None
    cnt = await db_fetchone("SELECT COUNT(*) AS c FROM party_members WHERE party_id=?", (pid,))
    if cnt and int(cnt["c"]) >= party_max_size():
        return False, "party_full"

    # Already in a party
    opid, _ = await party_of(invitee_uuid)
    if opid:
        return False, "target_in_party"

    now = _now()
    await DB.execute("INSERT OR REPLACE INTO party_invites(party_id, inviter_uuid, invitee_uuid, created_at) VALUES (?,?,?,?)",
                     (pid, inviter_uuid, invitee_uuid, now))
    await DB.execute("UPDATE parties SET updated_at=? WHERE party_id=?", (now, pid))
    await DB.commit()
    return True, "invited"

async def party_respond(invitee_uuid: str, party_id: str, accept: bool) -> tuple[bool, str]:
    assert DB is not None
    inv = await db_fetchone("SELECT inviter_uuid FROM party_invites WHERE party_id=? AND invitee_uuid=?",
                            (party_id, invitee_uuid))
    if not inv:
        return False, "no_invite"

    # Already in a party
    pid2, _ = await party_of(invitee_uuid)
    if pid2:
        # Consume invite
        await DB.execute("DELETE FROM party_invites WHERE party_id=? AND invitee_uuid=?", (party_id, invitee_uuid))
        await DB.commit()
        return False, "already_in_party"

    await DB.execute("DELETE FROM party_invites WHERE party_id=? AND invitee_uuid=?", (party_id, invitee_uuid))

    if not accept:
        await DB.commit()
        return True, "denied"

    # Ensure still exists and not full
    p = await db_fetchone("SELECT leader_uuid FROM parties WHERE party_id=? LIMIT 1", (party_id,))
    if not p:
        await DB.commit()
        return False, "party_missing"

    cnt = await db_fetchone("SELECT COUNT(*) AS c FROM party_members WHERE party_id=?", (party_id,))
    if cnt and int(cnt["c"]) >= party_max_size():
        await DB.commit()
        return False, "party_full"

    now = _now()
    await DB.execute("INSERT INTO party_members(party_id, uuid, role, joined_at) VALUES (?,?,?,?)",
                     (party_id, invitee_uuid, "member", now))
    await DB.execute("UPDATE parties SET updated_at=? WHERE party_id=?", (now, party_id))
    await DB.commit()
    return True, "joined"

async def party_leave(uuid: str) -> tuple[bool, str]:
    pid, role = await party_of(uuid)
    if not pid:
        return False, "not_in_party"

    assert DB is not None
    await DB.execute("DELETE FROM party_members WHERE party_id=? AND uuid=?", (pid, uuid))

    # If leader leaves, promote next member (oldest joined), otherwise disband if empty
    if role == "leader":
        nxt = await db_fetchone("SELECT uuid FROM party_members WHERE party_id=? ORDER BY joined_at ASC LIMIT 1", (pid,))
        if nxt:
            new_leader = str(nxt["uuid"])
            await DB.execute("UPDATE party_members SET role='leader' WHERE party_id=? AND uuid=?", (pid, new_leader))
            await DB.execute("UPDATE parties SET leader_uuid=?, updated_at=? WHERE party_id=?", (new_leader, _now(), pid))
            await DB.commit()
            return True, "leader_left_promoted"
        else:
            # No members left, disband
            await DB.execute("DELETE FROM parties WHERE party_id=?", (pid,))
            await DB.execute("DELETE FROM party_invites WHERE party_id=?", (pid,))
            await DB.commit()
            return True, "disbanded"

    # If empty, disband
    left = await db_fetchone("SELECT COUNT(*) AS c FROM party_members WHERE party_id=?", (pid,))
    if left and int(left["c"]) <= 0:
        await DB.execute("DELETE FROM parties WHERE party_id=?", (pid,))
        await DB.execute("DELETE FROM party_invites WHERE party_id=?", (pid,))
        await DB.commit()
        return True, "disbanded"

    await DB.execute("UPDATE parties SET updated_at=? WHERE party_id=?", (_now(), pid))
    await DB.commit()
    return True, "left"

async def rewards_trigger_on_session(uuid: str, ign: str | None, server: str) -> dict[str, Any]:
    """On player online session: trigger rewards + deliver pending to this server."""
    if not rewards_enabled():
        return {"enabled": False}

    assert DB is not None
    now = _now()
    server_l = (server or "").lower().strip()

    delivered = 0
    triggered = 0

    # Deliver pending for this server or wildcard
    pend = await db_fetchall("""SELECT id, server, reward_id, payload_json
                                FROM reward_pending
                                WHERE uuid=? AND delivered_at IS NULL AND (server=? OR server='*')
                                ORDER BY created_at ASC LIMIT 10""", (uuid, server_l))
    for r in pend:
        rid = int(r["id"])
        srv = r["server"]
        payload = {}
        with contextlib.suppress(Exception):
            payload = json.loads(r["payload_json"] or "{}") if r["payload_json"] else {}
        # If pending is wildcard, deliver to current server
        target_server = server_l if srv == "*" else srv

        delivery = payload.get("delivery") or {}
        typ = str(delivery.get("type") or "MACRO").upper()
        if typ not in ("MACRO", "EXEC", "EXEC_BATCH"):
            typ = "MACRO"

        # Default macro contract
        act_payload = {
            "uuid": uuid,
            "ign": ign or "",
            "reward_id": r["reward_id"],
        }
        if typ == "MACRO":
            act_payload["name"] = str(delivery.get("name") or "reward")
            act_payload["args"] = delivery.get("args") or {}
        elif typ == "EXEC":
            act_payload["command"] = str(delivery.get("command") or "")
        else:
            act_payload["commands"] = delivery.get("commands") or []

        await enqueue_action(target_server, typ, act_payload, created_by=None)
        await DB.execute("UPDATE reward_pending SET delivered_at=? WHERE id=?", (now, rid))
        delivered += 1

    # Trigger new rewards
    for rule in REWARDS_CFG:
        if not isinstance(rule, dict):
            continue
        if not rule.get("enabled", True):
            continue
        trig = str(rule.get("trigger") or "join").lower()
        if trig not in ("join", "session_online"):
            continue

        period = str(rule.get("period") or "daily").lower()
        key = _reward_period_key(period)

        rid = str(rule.get("id") or "").strip()
        if not rid:
            continue

        # Claim check
        row = await db_fetchone("SELECT 1 FROM reward_claims WHERE uuid=? AND reward_id=? AND key=? LIMIT 1",
                                (uuid, rid, key))
        if row:
            continue

        # Insert claim
        await DB.execute("INSERT INTO reward_claims(uuid,reward_id,key,claimed_at) VALUES (?,?,?,?)",
                         (uuid, rid, key, now))
        triggered += 1

        delivery = rule.get("delivery") or {}
        targets = rule.get("target_servers") or ["*"]
        if not isinstance(targets, list) or not targets:
            targets = ["*"]

        payload_json = json.dumps({"delivery": delivery}, separators=(",", ":"))
        for t in targets:
            srv = str(t or "").lower().strip()
            if not srv:
                continue
            await DB.execute("""INSERT INTO reward_pending(uuid,server,reward_id,payload_json,created_at)
                                  VALUES (?,?,?,?,?)""", (uuid, srv, rid, payload_json, now))

    await DB.commit()

    # Try one more pass to deliver freshly-triggered wildcards (cheap, bounded)
    if triggered:
        pend2 = await db_fetchall("""SELECT id, server, reward_id, payload_json
                                 FROM reward_pending
                                 WHERE uuid=? AND delivered_at IS NULL AND server='*'
                                 ORDER BY created_at ASC LIMIT 10""", (uuid,))
        for r in pend2:
            rid = int(r["id"])
            payload = {}
            with contextlib.suppress(Exception):
                payload = json.loads(r["payload_json"] or "{}") if r["payload_json"] else {}
            delivery = payload.get("delivery") or {}
            typ = str(delivery.get("type") or "MACRO").upper()
            if typ not in ("MACRO", "EXEC", "EXEC_BATCH"):
                typ = "MACRO"
            act_payload = {"uuid": uuid, "ign": ign or "", "reward_id": r["reward_id"]}
            if typ == "MACRO":
                act_payload["name"] = str(delivery.get("name") or "reward")
                act_payload["args"] = delivery.get("args") or {}
            elif typ == "EXEC":
                act_payload["command"] = str(delivery.get("command") or "")
            else:
                act_payload["commands"] = delivery.get("commands") or []
            await enqueue_action(server_l, typ, act_payload, created_by=None)
            await DB.execute("UPDATE reward_pending SET delivered_at=? WHERE id=?", (_now(), rid))
            delivered += 1
        await DB.commit()

    return {"enabled": True, "triggered": triggered, "delivered": delivered}


@api.post("/player/session")
async def api_player_session(request: Request):
    require_scope(request, "player:session")
    body = await request.body()
    try:
        j = json.loads(body.decode("utf-8"))
        if not isinstance(j, dict):
            raise ValueError("bad")
    except Exception:
        raise HTTPException(400, "Bad JSON")

    uuid = normalize_uuid(str(j.get("uuid") or ""))
    if not is_uuid(uuid):
        raise HTTPException(400, "Bad uuid")

    ign = (str(j.get("ign") or "")).strip() or None
    server = (str(j.get("server") or "")).strip() or None
    if server:
        require_server_binding(request, server)
    state = (str(j.get("state") or "online")).strip().lower()
    if state not in ("online", "offline"):
        state = "online"

    await presence_set(uuid, ign, server.lower() if server else None, state)

    out: dict[str, Any] = {"ok": True, "uuid": uuid, "state": state}
    if state == "online" and server:
        out["rewards"] = await rewards_trigger_on_session(uuid, ign, server)

    return out


@api.get("/mc/uuid/{name}")
async def api_mc_uuid(name: str, request: Request):
    require_scope(request, "mc:lookup")
    body = await request.body()
    name = (name or "").strip()
    if not name or len(name) > 16:
        raise HTTPException(400, "Bad name")
    uuid, canon, source = await mc_lookup_name(name)
    return {"ok": True, "name": canon or name, "uuid": uuid or "", "source": source}

@api.get("/mc/name/{uuid}")
async def api_mc_name(uuid: str, request: Request):
    require_scope(request, "mc:lookup")
    body = await request.body()
    u = normalize_uuid(str(uuid or ""))
    if not is_uuid(u):
        raise HTTPException(400, "Bad uuid")
    name, canon, source = await mc_lookup_uuid(u)
    return {"ok": True, "uuid": u, "name": name or "", "source": source}

@api.get("/social/friends/{uuid}")
async def api_social_friends(uuid: str, request: Request):
    require_scope(request, "social:read")
    body = await request.body()
    u = normalize_uuid(str(uuid or ""))
    if not is_uuid(u):
        raise HTTPException(400, "Bad uuid")
    if not social_enabled():
        return {"ok": True, "enabled": False, "friends": [], "requests": []}
    return {"ok": True, "enabled": True, "friends": await friends_list(u), "requests": await friend_requests_incoming(u)}

@api.post("/social/friends/request")
async def api_social_friends_request(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    try:
        j = json.loads(body.decode("utf-8"))
    except Exception:
        raise HTTPException(400, "Bad JSON")
    from_uuid = normalize_uuid(str(j.get("from_uuid") or ""))
    to_uuid = normalize_uuid(str(j.get("to_uuid") or ""))
    if not is_uuid(from_uuid) or not is_uuid(to_uuid):
        raise HTTPException(400, "Bad uuid")
    ok, status = await friend_request_create(from_uuid, to_uuid)
    return {"ok": ok, "status": status}

@api.post("/social/friends/respond")
async def api_social_friends_respond(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    try:
        j = json.loads(body.decode("utf-8"))
    except Exception:
        raise HTTPException(400, "Bad JSON")
    to_uuid = normalize_uuid(str(j.get("to_uuid") or ""))
    from_uuid = normalize_uuid(str(j.get("from_uuid") or ""))
    accept = bool(j.get("accept"))
    if not is_uuid(from_uuid) or not is_uuid(to_uuid):
        raise HTTPException(400, "Bad uuid")
    ok, status = await friend_request_respond(to_uuid, from_uuid, accept)
    return {"ok": ok, "status": status}

@api.post("/social/friends/block")
async def api_social_friends_block(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    try:
        j = json.loads(body.decode("utf-8"))
    except Exception:
        raise HTTPException(400, "Bad JSON")
    uuid = normalize_uuid(str(j.get("uuid") or ""))
    target = normalize_uuid(str(j.get("target_uuid") or ""))
    block = bool(j.get("block", True))
    if not is_uuid(uuid) or not is_uuid(target):
        raise HTTPException(400, "Bad uuid")
    ok, status = await friend_block_set(uuid, target, block)
    return {"ok": ok, "status": status}

@api.post("/social/friends/remove")
async def api_social_friends_remove(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    try:
        j = json.loads(body.decode("utf-8"))
    except Exception:
        raise HTTPException(400, "Bad JSON")
    uuid = normalize_uuid(str(j.get("uuid") or ""))
    target = normalize_uuid(str(j.get("target_uuid") or ""))
    if not is_uuid(uuid) or not is_uuid(target):
        raise HTTPException(400, "Bad uuid")
    ok, status = await friend_remove(uuid, target)
    return {"ok": ok, "status": status}

@api.get("/social/party/{uuid}")
async def api_social_party(uuid: str, request: Request):
    require_scope(request, "social:read")
    body = await request.body()
    u = normalize_uuid(str(uuid or ""))
    if not is_uuid(u):
        raise HTTPException(400, "Bad uuid")
    if not social_enabled():
        return {"ok": True, "enabled": False, "in_party": False}
    s = await party_state_for(u)
    s["ok"] = True
    s["enabled"] = True
    return s

@api.get("/social/party/invites/{uuid}")
async def api_social_party_invites(uuid: str, request: Request):
    require_scope(request, "social:read")
    body = await request.body()
    u = normalize_uuid(str(uuid or ""))
    if not is_uuid(u):
        raise HTTPException(400, "Bad uuid")
    if not social_enabled():
        return {"ok": True, "enabled": False, "invites": []}
    return {"ok": True, "enabled": True, "invites": await party_invites_for(u)}

@api.post("/social/party/create")
async def api_social_party_create(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    j = json.loads(body.decode("utf-8"))
    uuid = normalize_uuid(str(j.get("uuid") or ""))
    if not is_uuid(uuid):
        raise HTTPException(400, "Bad uuid")
    if not social_enabled():
        return {"ok": True, "enabled": False}
    s = await party_create(uuid)
    s["ok"] = True
    return s

@api.post("/social/party/invite")
async def api_social_party_invite(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    j = json.loads(body.decode("utf-8"))
    uuid = normalize_uuid(str(j.get("uuid") or ""))
    target = normalize_uuid(str(j.get("target_uuid") or ""))
    if not is_uuid(uuid) or not is_uuid(target):
        raise HTTPException(400, "Bad uuid")
    if not social_enabled():
        return {"ok": True, "enabled": False}
    ok, status = await party_invite(uuid, target)
    return {"ok": ok, "status": status}

@api.post("/social/party/respond")
async def api_social_party_respond(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    j = json.loads(body.decode("utf-8"))
    uuid = normalize_uuid(str(j.get("uuid") or ""))
    party_id = str(j.get("party_id") or "").strip()
    accept = bool(j.get("accept"))
    if not is_uuid(uuid) or not party_id:
        raise HTTPException(400, "Bad args")
    if not social_enabled():
        return {"ok": True, "enabled": False}
    ok, status = await party_respond(uuid, party_id, accept)
    return {"ok": ok, "status": status}

@api.post("/social/party/leave")
async def api_social_party_leave(request: Request):
    require_scope(request, "social:write")
    body = await request.body()
    j = json.loads(body.decode("utf-8"))
    uuid = normalize_uuid(str(j.get("uuid") or ""))
    if not is_uuid(uuid):
        raise HTTPException(400, "Bad uuid")
    if not social_enabled():
        return {"ok": True, "enabled": False}
    ok, status = await party_leave(uuid)
    return {"ok": ok, "status": status}



@api.get("/storefront/linked")
async def api_storefront_linked(request: Request):
    """
    Storefront helper: given a Discord OAuth access token, return linked Minecraft accounts.

    Callers must:
      - be Orbis-signed (Signature v2) and scoped: storefront:linked
      - include Authorization: Bearer <discord_oauth_access_token>
    """
    require_scope(request, "storefront:linked")

    auth = (request.headers.get("authorization") or "").strip()
    if not auth.lower().startswith("bearer "):
        raise HTTPException(401, "Missing Authorization Bearer token")
    token = auth.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(401, "Missing Authorization token")

    # Validate token with Discord and read user id.
    if HTTP is None:
        raise HTTPException(500, "HTTP client not ready")

    r = await HTTP.get("https://discord.com/api/v10/users/@me", headers={"Authorization": f"Bearer {token}"})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid Discord token")
    me = r.json() if isinstance(r.json(), dict) else {}
    did = str(me.get("id") or "").strip()
    if not did.isdigit():
        raise HTTPException(401, "Invalid Discord identity")
    discord_id = int(did)

    rows = await db_fetchall(
        "SELECT uuid, ign, survival_access FROM access WHERE discord_id=? AND linked=1 ORDER BY ign COLLATE NOCASE",
        (discord_id,),
    )
    accounts = []
    for row in rows or []:
        accounts.append(
            {
                "uuid": str(row["uuid"]),
                "ign": str(row["ign"]),
                "survival_access": bool(row["survival_access"]),
            }
        )
    return {"ok": True, "discord_id": discord_id, "accounts": accounts}


@api.get("/storefront/access")
async def api_storefront_access(request: Request):
    """
    Storefront helper: resolve admin access for a Discord OAuth token.

    Callers must:
      - be Orbis-signed (Signature v2) and scoped: storefront:linked
      - include Authorization: Bearer <discord_oauth_access_token>
    """
    require_scope(request, "storefront:linked")

    auth = (request.headers.get("authorization") or "").strip()
    if not auth.lower().startswith("bearer "):
        raise HTTPException(401, "Missing Authorization Bearer token")
    token = auth.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(401, "Missing Authorization token")

    if HTTP is None:
        raise HTTPException(500, "HTTP client not ready")

    r = await HTTP.get("https://discord.com/api/v10/users/@me", headers={"Authorization": f"Bearer {token}"})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid Discord token")
    me = r.json() if isinstance(r.json(), dict) else {}
    did = str(me.get("id") or "").strip()
    if not did.isdigit():
        raise HTTPException(401, "Invalid Discord identity")
    discord_id = int(did)

    member = None
    guild = client.get_guild(GUILD_ID) if GUILD_ID else None
    if guild is not None:
        member = guild.get_member(discord_id)
        if member is None:
            with contextlib.suppress(Exception):
                member = await asyncio.wait_for(guild.fetch_member(discord_id), timeout=3.0)

    # Owner should always be recognized from OWNER_DISCORD_IDS even if guild member
    # fetch is temporarily unavailable.
    is_owner_access = is_owner(discord_id)
    is_admin_access = bool(is_owner_access or (member is not None and is_admin(member)))
    return {
        "ok": True,
        "discord_id": discord_id,
        "is_admin": is_admin_access,
        "is_owner": is_owner_access,
    }


@api.get("/config/bundle/{agent_type}/{server}")
async def get_config_bundle(request: Request, agent_type: str, server: str):
    require_scope(request, "config:read")
    s = normalize_server(server)
    require_server_binding(request, s)
    a = normalize_agent_type(agent_type)
    if a not in ("paper", "velocity"):
        raise HTTPException(400, "Unsupported agentType")

    desired = await get_desired_config(a, s)
    expires_at = datetime.fromtimestamp(now_ts() + int(desired["expires_in_seconds"]), tz=timezone.utc).isoformat()
    unsigned = {
        "version": int(desired["version"]),
        "serverName": str(desired["server_name"]),
        "endpoints": desired["endpoints"],
        "keyId": CONFIG_SIGNING_KEY_ID,
        "polling": {
            "intervalSeconds": int(desired["poll_seconds"]),
            "jitterSeconds": int(desired["poll_jitter_seconds"]),
        },
        "expiresAt": expires_at,
    }
    signature = sign_config_manifest(unsigned)
    return {**unsigned, "signature": signature}


@api.post("/config/report-applied")
async def post_config_report_applied(request: Request):
    require_scope(request, "config:report")
    body = await request.json()
    a = normalize_agent_type(str(body.get("agentType") or ""))
    s = normalize_server(str(body.get("server") or ""))
    node_id = truncate(str(body.get("nodeId") or ""), 120)
    config_version = int(body.get("configVersion") or 0)
    config_hash = truncate(str(body.get("configHash") or ""), 128)
    key_id = truncate(str(body.get("keyId") or ""), 64)
    details = body.get("details") if isinstance(body.get("details"), dict) else {}

    if a not in ("paper", "velocity"):
        raise HTTPException(400, "Unsupported agentType")
    if not s or not node_id or config_version <= 0 or not config_hash:
        raise HTTPException(400, "Missing required fields")

    require_server_binding(request, s)
    assert DB is not None
    await DB.execute(
        "INSERT INTO config_applied_reports(agent_type, server, node_id, config_version, config_hash, key_id, reported_at, details_json) VALUES (?,?,?,?,?,?,?,?)",
        (a, s, node_id, config_version, config_hash, key_id, now_ts(), json.dumps(details, ensure_ascii=False)),
    )
    await DB.commit()
    return {"ok": True}


@api.get("/config/state")
async def get_config_state(request: Request):
    require_scope(request, "config:state")
    assert DB is not None
    rows = await db_fetchall(
        "SELECT d.agent_type, d.server, d.version, d.updated_at, r.node_id, r.config_version, r.config_hash, r.reported_at "
        "FROM config_desired d LEFT JOIN config_applied_reports r ON r.id = ("
        "SELECT id FROM config_applied_reports r2 WHERE r2.agent_type=d.agent_type AND r2.server=d.server ORDER BY r2.reported_at DESC LIMIT 1) "
        "ORDER BY d.agent_type, d.server"
    )
    items = []
    for r in rows or []:
        stale = (int(r["config_version"] or 0) != int(r["version"] or 0)) or ((now_ts() - int(r["reported_at"] or 0)) > CONFIG_EXPIRES_IN_SECONDS)
        items.append({
            "agentType": r["agent_type"],
            "server": r["server"],
            "desiredVersion": int(r["version"] or 0),
            "desiredUpdatedAt": int(r["updated_at"] or 0),
            "nodeId": r["node_id"],
            "appliedVersion": int(r["config_version"] or 0),
            "appliedHash": r["config_hash"],
            "reportedAt": int(r["reported_at"] or 0),
            "stale": bool(stale),
        })
    return {"ok": True, "items": items}


@api.get("/status/summary")
async def api_status_summary(request: Request):
    """
    Machine-friendly status summary for the Orbis storefront and dashboards.

    Callers must be Orbis-signed (Signature v2) and scoped: status:read
    """
    require_scope(request, "status:read")

    now = now_ts()
    servers = await get_status_servers()
    out = []
    for s in servers:
        pol = await get_policy(s)
        maint = bool(pol.get("maintenance"))
        hb = await db_fetchone("SELECT last_seen FROM server_heartbeats WHERE server=?", (s,))
        last_seen = int(hb["last_seen"]) if hb and hb["last_seen"] else 0
        age = (now - last_seen) if last_seen else None

        metrics = SERVER_METRICS.get(s) or {}
        tps = float(metrics.get("tps") or 0) if str(metrics.get("tps") or "").replace(".", "", 1).isdigit() else None
        mspt = float(metrics.get("mspt") or 0) if str(metrics.get("mspt") or "").replace(".", "", 1).isdigit() else None
        online = metrics.get("players_online") or metrics.get("online")
        maxp = metrics.get("players_max") or metrics.get("max")
        ver = metrics.get("version")

        state = "offline"
        if maint:
            state = "maintenance"
        elif last_seen and age is not None and age <= STATUS_UP_SECONDS:
            degraded = False
            if tps is not None and tps < STATUS_TPS_WARN:
                degraded = True
            if mspt is not None and mspt > STATUS_MSPT_WARN:
                degraded = True
            state = "degraded" if degraded else "online"

        out.append(
            {
                "server": s,
                "state": state,
                "maintenance": maint,
                "last_seen": last_seen,
                "age_seconds": age,
                "tps": tps,
                "mspt": mspt,
                "players_online": online,
                "players_max": maxp,
                "version": ver,
            }
        )

    queue = await db_fetchall("SELECT status, COUNT(1) AS c FROM actions GROUP BY status") if DB is not None else []
    queue_depth = 0
    queue_failed = 0
    queue_done = 0
    for r in queue or []:
        st = str(r.get("status") or "")
        c = int(r.get("c") or 0)
        if st in ("pending", "leased"):
            queue_depth += c
        elif st == "failed":
            queue_failed += c
        elif st == "done":
            queue_done += c

    tebex_rows = await db_fetchall("SELECT status, COUNT(1) AS c FROM tebex_events GROUP BY status") if DB is not None else []
    tebex_reject_reasons = {}
    if DB is not None:
        reason_rows = await db_fetchall("SELECT summary, COUNT(1) AS c FROM tebex_events WHERE status='rejected' GROUP BY summary ORDER BY c DESC LIMIT 12")
        for rr in reason_rows or []:
            tebex_reject_reasons[str(rr.get("summary") or "unknown")] = int(rr.get("c") or 0)

    tebex_counts = {}
    for r in tebex_rows or []:
        tebex_counts[str(r.get("status") or "unknown")] = int(r.get("c") or 0)

    return {"ok": True, "ts": now, "servers": out, "queue": {"depth": queue_depth, "done": queue_done, "failed": queue_failed}, "tebex": {"counts": tebex_counts, "reject_reasons": tebex_reject_reasons}}



@api.on_event("shutdown")
async def _shutdown():
    global HTTP, DB
    if HTTP is not None:
        with contextlib.suppress(Exception):
            await HTTP.aclose()
        HTTP = None
    if DB is not None:
        with contextlib.suppress(Exception):
            await DB.close()
        DB = None
# ============================================================
# Entrypoint
# ============================================================

async def run_api():
    config = uvicorn.Config(api, host=API_BIND_HOST, port=API_BIND_PORT, log_level="info")
    server = uvicorn.Server(config)
    await server.serve()

async def main():
    global HTTP
    await db_init()
    await db_init_social()
    await migrate_identity_keys()
    reload_social_configs()
    load_tebex_map()
    load_tebex_policy()
    HTTP = httpx.AsyncClient(timeout=5.0)

    # Best-effort DB persistence for nonces (buffered)
    if (NONCE_DB_MODE or 'buffered').lower() != 'off':
        asyncio.create_task(nonce_db_writer())

    asyncio.create_task(audit_worker())
    asyncio.create_task(giveaway_watcher())
    asyncio.create_task(ticket_watcher())
    asyncio.create_task(prune_expired_auth_sessions())
    asyncio.create_task(revalidate_cracked_accounts())

    await asyncio.gather(run_api(), client.start(DISCORD_TOKEN))

if __name__ == "__main__":
    asyncio.run(main())
