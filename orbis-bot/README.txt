Orbis Cloud Bot (secure v3)

This is a single-file Discord bot + FastAPI service that provides:
- Discord ↔ Minecraft linking
- Proxy gating endpoints used by Velocity
- Secure action queue (proxy + Paper agents can poll)
- Tickets + Giveaways
- Mojang-backed MC lookup (name <-> UUID) with caching
- Audit log

Windows quickstart (PowerShell)

1) Install Python 3.12 (recommended). Confirm:
   py -3.12 -V

2) Create venv + install deps:
   py -3.12 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install --upgrade pip
   pip install -r requirements.txt

3) Configure:
   copy .env.example .env
   notepad .env

4) Run:
   python bot.py

Notes
- If you previously used Python 3.14+ and saw Rust/pydantic errors, switch to Python 3.12.
- Keep API bound to 127.0.0.1 unless you add HTTPS + firewall allowlisting.
