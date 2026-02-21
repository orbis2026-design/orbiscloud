# Orbis Tebex Storefront (Headless)

A minimal, premium storefront for your Minecraft network powered by **Tebex Headless API** + **embedded Tebex checkout**.

Design goals:
- Modern + minimal UI (Orbis gradient + rank gradients)
- Storefront-only fulfillment (prevents spoofing)
- Tight integration with Orbis Cloud + Discord link system

---

## What’s included
- Next.js (App Router) + Tailwind
- Brand tokens: Orbis gradient + rank gradients
- NextAuth (Discord OAuth) for storefront sign-in
- Orbis Cloud signed calls (Signature v2) to resolve linked Minecraft accounts
- Tebex Headless proxy routes:
  - `GET /api/tebex/listings`
  - `POST /api/tebex/basket` (creates a basket **with custom.orbis_uuid**)
  - `GET /api/tebex/basket/:ident`
  - `POST /api/tebex/basket/:ident/packages`
- `/link` page to pick your linked Minecraft identity
- Embedded checkout page (`/checkout?ident=...`) using `https://js.tebex.io/v/1.js`

---

## Requirements
- Node.js 20+ (Node 22 recommended)
- Tebex store with **Headless API** enabled (webstore token)
- Discord Developer Portal app (OAuth2)
- Orbis Cloud running with `ORBIS_KEYRING_JSON` configured

---

## Quickstart (any OS)
1) Copy env
```bash
cp .env.example .env
```

2) Fill `.env`:
- `TEBEX_WEBSTORE_TOKEN`
- `PUBLIC_BASE_URL`
- Discord OAuth: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`
- NextAuth: `NEXTAUTH_URL`, `NEXTAUTH_SECRET`
- Orbis Cloud: `ORBIS_CLOUD_BASE_URL`, `ORBIS_STOREFRONT_SECRET`

3) Install + run
```bash
npm i
npm run dev
```
Open http://localhost:3000

---

## Orbis Cloud requirements (storefront-only)
This storefront creates Tebex baskets with:
- `custom.orbis_uuid`
- `custom.orbis_ign`
- `custom.orbis_discord_id`

Orbis Cloud is configured to **reject any Tebex payment.completed** event missing `custom.orbis_uuid`. That means:
- Purchases from the classic Tebex store page will be ignored/rejected
- Only purchases made through this frontend will be fulfilled

---

## Hosting options (by $/month)
This is a Next.js app with server routes.

$0 (good for MVP)
- Vercel hobby tier
- Netlify starter tier
- Cloudflare Pages + Functions/Workers

Low-cost paid (simpler ops)
- Fly.io
- Railway
- Render

VPS (maximum control)
- Hetzner / DigitalOcean / Linode (Docker + Caddy/Nginx)

Pricing changes often. Check provider pages for current limits.

---

## Roadmap
See `docs/ROADMAP.md`.
