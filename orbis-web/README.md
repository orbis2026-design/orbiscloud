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

## Milestone plan (execution order)

### Milestone 1 (active)
- [x] Next.js 15 + TS strict + Tailwind baseline
- [x] Auth.js credentials login + RBAC (`USER | EDITOR | ADMIN`)
- [x] Studio and Admin route protection baseline
- [x] Prisma + PostgreSQL + seed baseline
- [x] Orbis Cloud Signature v2 + Discord bearer forwarding helper (`src/lib/orbis-cloud.ts`)
- [x] Protected Orbis linked-account proxy endpoint (`POST /api/orbis/linked`)
- [x] Add dedicated Studio UI for linked-account lookup and receiver selection

### Milestone 2
- [x] Visual block builder (drag/reorder + typed field editors)
- [x] Split preview pane / iframe live preview
- [x] Revision browser + rollback flow

### Milestone 3
- [x] Public renderer improvements + metadata controls + sitemap enhancements
- [x] Better cache strategy for settings/pages
- [x] Site search UX iteration

### Milestone 4
- [x] Tebex catalog sync + safe webhook ingest (verification/idempotency)
  - Includes `/api/tebex/webhook` signature+idempotency ingest and `/admin/catalog` sync action.
- [x] Admin transaction and fulfillment operations UI
  - Baseline Tebex event viewer available at `/admin/transactions` with status filters + drill-down event detail pages.

### Milestone 5
- [x] Media pipeline: local dev + S3/R2 production
- [x] Asset browser integration in Studio blocks

### Milestone 6
- [ ] Forums decision: Discourse integration path (recommended) and SSO bridge


## Milestone 5 implementation notes

- `MEDIA_STORAGE_DRIVER=local|s3` now controls where Studio uploads are written.
- S3-compatible providers are supported via endpoint + public base URL (AWS S3, Cloudflare R2, MinIO).
- Studio page editor now includes media library selectors for Hero image and Gallery blocks.
