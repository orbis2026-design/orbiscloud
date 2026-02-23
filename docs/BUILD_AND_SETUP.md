# Build and Setup

`docs/USER_GUIDE.md` is the canonical operator document.

This file is a concise build/deploy reference.

## Build commands

### orbis-bot
```bash
cd orbis-bot
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python bot.py
```

### orbis-velocity-link
```bash
cd orbis-velocity-link
./gradlew clean build
```

### orbis-paper-agent
```bash
cd orbis-paper-agent
./gradlew clean build
```

### orbis-web
```bash
cd orbis-web
pnpm install
pnpm prisma migrate deploy
pnpm build
pnpm start
```

## Bootstrap order
1. orbis-bot
2. orbis-velocity-link
3. orbis-paper-agent
4. orbis-web

## Critical production notes
- Externalize runtime env/secrets (e.g., `/etc/orbis/*`).
- Use absolute paths in service units.
- Treat `203/EXEC` as execution path/permissions/service-unit issue first.


## Discord OAuth production checks
- `NEXTAUTH_URL` uses the real HTTPS site origin (not localhost).
- Discord OAuth redirect URI includes `https://playorbis.org/api/auth/callback/discord`.
- Cloudflare/edge path preserves host and `X-Forwarded-Proto=https`.
