# Orbis Network Platform

Production-minded Next.js 15 + Postgres platform that starts as a Tebex-backed store and grows into a full network site
(news, media, forums, and an in-browser Studio).

## Quickstart (Ubuntu 24.04)

### 1) Install Node LTS + pnpm

```bash
sudo apt update
sudo apt install -y curl ca-certificates gnupg

curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt install -y nodejs

corepack enable
corepack prepare pnpm@9.15.5 --activate

node -v
pnpm -v
```

### 2) Start Postgres (and optional Redis)

```bash
docker compose up -d
```

### 3) Configure environment

```bash
cp .env.example .env
openssl rand -base64 32
```

Paste that into `NEXTAUTH_SECRET`.

Ensure `DATABASE_URL` matches your Postgres settings.

### 4) Install deps, migrate, seed

```bash
pnpm install
pnpm prisma:generate
pnpm prisma:deploy
pnpm db:seed
```

### 5) Run dev server

```bash
pnpm dev
```

Visit:
- Home: http://localhost:3000
- Login: http://localhost:3000/login
- Studio: http://localhost:3000/studio
- Admin: http://localhost:3000/admin

Seeded admin:
- Email: `admin@orbis.local`
- Password: `adminadmin`

**Change this immediately in production.**

## Production deployment (Primary: systemd + Caddy)

### Build

```bash
pnpm install --prod=false
pnpm prisma:generate
pnpm build
```

### systemd service

Create: `/etc/systemd/system/orbis.service`

```ini
[Unit]
Description=Orbis Next.js App
After=network.target

[Service]
Type=simple
WorkingDirectory=/var/www/orbis
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start -p 3000
Restart=always
Environment=NODE_ENV=production
EnvironmentFile=/var/www/orbis/.env

[Install]
WantedBy=multi-user.target
```

Enable + start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now orbis
sudo systemctl status orbis --no-pager
```

### Caddy reverse proxy

Install Caddy (official packages recommended), then configure:

`/etc/caddy/Caddyfile`

```caddy
orbis.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

Reload:

```bash
sudo systemctl reload caddy
```

## Quality gates

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```

## Notes

- The Studio in Milestone 1 is a safe draft/publish baseline. Milestone 2 adds the block builder UI.
- Media uploads in dev are stored under `public/uploads` and tracked in the `Media` table.
