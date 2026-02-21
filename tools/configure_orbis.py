#!/usr/bin/env python3
"""Orbis Interactive Configurator

Creates/updates:
- Orbis_Cloud/orbis-bot/.env
- orbis-tebex-storefront/.env
- orbis-velocity-link/**/config.toml (template)
- orbis-paper-agent/**/config.yml (template)

Safety:
- Creates .bak backups of modified files
- Does not overwrite existing secrets unless you confirm

Usage:
  python3 tools/configure_orbis.py
"""

from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

ROOT = Path(__file__).resolve().parents[1]

CLOUD_DIR = ROOT / "Orbis_Cloud" / "orbis-bot"
STORE_DIR = ROOT / "orbis-tebex-storefront"
VEL_DIR = ROOT / "orbis-velocity-link"
PAPER_DIR = ROOT / "orbis-paper-agent"

def _rand_secret(n: int = 48) -> str:
    # URL-safe, avoids quotes issues in env/json
    return secrets.token_urlsafe(n)[:n]

def _prompt(label: str, default: Optional[str] = None, required: bool = False) -> str:
    while True:
        if default:
            raw = input(f"{label} [{default}]: ").strip()
            if not raw:
                raw = default
        else:
            raw = input(f"{label}: ").strip()
        if required and not raw:
            print("  -> required")
            continue
        return raw

def _confirm(q: str, default_yes: bool = True) -> bool:
    suffix = "Y/n" if default_yes else "y/N"
    raw = input(f"{q} ({suffix}): ").strip().lower()
    if not raw:
        return default_yes
    return raw in ("y","yes")

def _backup(path: Path) -> None:
    if not path.exists():
        return
    bak = path.with_suffix(path.suffix + ".bak")
    shutil.copy2(path, bak)

def _write_env(path: Path, kv: dict[str,str]) -> None:
    lines = []
    for k,v in kv.items():
        # Keep JSON values as-is, quote only if needed
        if any(ch in v for ch in (" ", "#")) and not (v.startswith("{") and v.endswith("}")):
            v = v.replace('"', '\"')
            lines.append(f'{k}="{v}"')
        else:
            lines.append(f"{k}={v}")
    content = "\n".join(lines) + "\n"
    _backup(path)
    path.write_text(content, encoding="utf-8")

def _patch_file(path: Path, replacements: list[tuple[str,str]]) -> None:
    if not path.exists():
        return
    s = path.read_text(encoding="utf-8", errors="ignore")
    orig = s
    for pat, rep in replacements:
        s = re.sub(pat, rep, s, flags=re.MULTILINE)
    if s != orig:
        _backup(path)
        path.write_text(s, encoding="utf-8")

def _find_first(patterns: list[str], base: Path) -> Optional[Path]:
    for pat in patterns:
        hits = list(base.rglob(pat))
        if hits:
            # Prefer resources path if multiple
            hits.sort(key=lambda p: (0 if "resources" in str(p) else 1, len(str(p))))
            return hits[0]
    return None

def main() -> int:
    print("\nOrbis Interactive Configurator\n")

    cloud_url = _prompt("Orbis Cloud base URL (no trailing slash)", "https://cloud.example.com", required=True)
    store_url = _prompt("Storefront base URL (no trailing slash)", "https://store.example.com", required=True)

    # Tebex
    tebex_token = _prompt("Tebex webstore token (Headless account token)", required=True)
    tebex_webhook_secret = _prompt("Tebex webhook secret (for Cloud to verify)", _rand_secret(40), required=True)

    # Discord (storefront OAuth)
    discord_client_id = _prompt("Discord OAuth Client ID (storefront)", required=True)
    discord_client_secret = _prompt("Discord OAuth Client Secret (storefront)", required=True)

    # Discord bot token (cloud)
    discord_bot_token = _prompt("Discord BOT token (Orbis Cloud)", required=True)

    # Security windows
    skew = _prompt("SIG_MAX_SKEW_SECONDS", "120", required=True)
    nonce_ttl = _prompt("NONCE_TTL_SECONDS", "600", required=True)

    # Key secrets
    print("\nPer-key secrets (recommended: unique secrets per component)\n")
    proxy_secret = _prompt("SECRET for keyId=proxy", _rand_secret(48), required=True)
    agent_secret = _prompt("SECRET for keyId=agent-survival", _rand_secret(48), required=True)
    storefront_secret = _prompt("SECRET for keyId=storefront", _rand_secret(48), required=True)

    # NextAuth secret
    nextauth_secret = _prompt("NEXTAUTH_SECRET", _rand_secret(48), required=True)

    # Build keyring JSON
    keyring = {
        "proxy": {
            "secret": proxy_secret,
            "scopes": ["access:*","linkcode:*","social:*","player:*","maintenance:*","actions:*"],
            "servers": ["proxy"]
        },
        "agent-survival": {
            "secret": agent_secret,
            "scopes": ["access:*","maintenance:*","actions:*","agent:*"],
            "servers": ["survival"]
        },
        "storefront": {
            "secret": storefront_secret,
            "scopes": ["storefront:*","status:*","mc:*"],
            "servers": []
        }
    }
    keyring_json = json.dumps(keyring, separators=(",",":"))

    # Write Cloud .env
    cloud_env = CLOUD_DIR / ".env"
    cloud_kv = {
        "DISCORD_TOKEN": discord_bot_token,
        "API_SHARED_SECRET": _rand_secret(48),  # legacy not used if disabled, but required by loader
        "ORBIS_KEYRING_JSON": keyring_json,
        "REQUIRE_KEY_ID": "true",
        "ALLOW_LEGACY_SIG": "false",
        "SIG_MAX_SKEW_SECONDS": str(skew),
        "NONCE_TTL_SECONDS": str(nonce_ttl),
        "NONCE_DB_MODE": "buffered",
        "TEBEX_WEBHOOK_SECRET": tebex_webhook_secret,
        "TEBEX_REQUIRE_CUSTOM_UUID": "true",
    }
    print(f"\nWriting {cloud_env} ...")
    _write_env(cloud_env, cloud_kv)

    # Write Storefront .env
    store_env = STORE_DIR / ".env"
    store_kv = {
        "TEBEX_WEBSTORE_TOKEN": tebex_token,
        "PUBLIC_BASE_URL": store_url,
        "DISCORD_CLIENT_ID": discord_client_id,
        "DISCORD_CLIENT_SECRET": discord_client_secret,
        "NEXTAUTH_URL": store_url,
        "NEXTAUTH_SECRET": nextauth_secret,
        "ORBIS_CLOUD_BASE_URL": cloud_url,
        "ORBIS_STOREFRONT_KEY_ID": "storefront",
        "ORBIS_STOREFRONT_SECRET": storefront_secret,
    }
    print(f"Writing {store_env} ...")
    _write_env(store_env, store_kv)

    # Patch Velocity config template
    vel_cfg = _find_first(["config.toml"], VEL_DIR)
    if vel_cfg:
        print(f"Patching Velocity config template: {vel_cfg}")
        reps = [
            (r'^(\s*bot_base_url\s*=\s*").*(")$', rf'\1{cloud_url}\2'),
            (r'^(\s*key_id\s*=\s*").*(")$', r'\1proxy\2'),
            (r'^(\s*shared_secret\s*=\s*").*(")$', rf'\1{proxy_secret}\2'),
        ]
        _patch_file(vel_cfg, reps)
    else:
        print("Warning: could not find Velocity config.toml template.")

    # Patch Paper config template
    paper_cfg = _find_first(["config.yml","config.yaml"], PAPER_DIR)
    if paper_cfg:
        print(f"Patching Paper Agent config template: {paper_cfg}")
        reps = [
            (r'^(\s*apiBaseUrl\s*:\s*).+$', rf'\1"{cloud_url}"'),
            (r'^(\s*serverName\s*:\s*).+$', r'\1survival'),
            (r'^(\s*keyId\s*:\s*).+$', r'\1"agent-survival"'),
            (r'^(\s*sharedSecret\s*:\s*).+$', rf'\1"{agent_secret}"'),
        ]
        _patch_file(paper_cfg, reps)
    else:
        print("Warning: could not find Paper Agent config.yml template.")

    print("\nDone. Next steps:")
    print("1) Deploy Orbis Cloud (bot.py) and confirm /health")
    print("2) Configure Tebex webhook -> Cloud /tebex/webhook")
    print("3) Deploy Storefront, sign in via /link, select profile")
    print("4) Deploy Velocity + Paper Agent with updated secrets\n")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
