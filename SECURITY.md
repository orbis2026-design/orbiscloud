# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in this project, please report it responsibly. **Do not open a public GitHub issue for security vulnerabilities.**

Contact the maintainer directly via Discord or GitHub private messaging. Please include:

- A description of the vulnerability and its potential impact.
- Steps to reproduce or proof-of-concept.
- Any suggested remediation if known.

You can expect an acknowledgement within 48 hours and a resolution timeline within 7 days for critical issues.

## Scope

This repository contains the source code for the Orbis Network infrastructure:

- **orbis-bot** — Discord bot + FastAPI backend (Python)
- **orbis-web** — Next.js storefront and admin panel
- **orbis-velocity-link** — Velocity proxy plugin (Java)
- **orbis-paper-agent** — Paper backend plugin (Java)
- **orbis-host-agent** — Host-level service control agent (Python)

## Configuration and Secrets

All runtime secrets are loaded from environment variables. No production secrets are stored in this repository.

The `.env.example` files contain placeholder values only. Actual secrets (Discord tokens, API keys, database URLs, signing keys) must be set in deployment-specific `.env` files or a secrets manager and must never be committed to version control.

Key variables to protect in production:
- `DISCORD_TOKEN` — Discord bot token
- `ORBIS_KEYRING_JSON` — Per-component signing key material
- `API_SHARED_SECRET` — Legacy HMAC shared secret (prefer keyring)
- `TEBEX_WEBHOOK_SECRET` — Tebex webhook validation secret
- `NEXTAUTH_SECRET` / `AUTH_SECRET` — NextAuth session signing key
- `DATABASE_URL` — PostgreSQL connection string
- `MFA_ENCRYPTION_KEY` — MFA secret encryption key
- `ORBIS_STOREFRONT_SECRET` — Storefront signing key
- AI provider API keys (stored in database settings, not env)

## Known Non-Issues

- Default `SEED_ADMIN_PASSWORD=adminadmin` in `seed.ts` is a development-only default for local database seeding. Change it before running in production via the `SEED_ADMIN_PASSWORD` environment variable.
- Config files (`config.toml`, `config.yml`) in this repo contain placeholder values such as `CHANGE_THIS_TO_MATCH_BOT`; replace them before deployment.
