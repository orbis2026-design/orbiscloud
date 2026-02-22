# Configuration

## Media storage (Milestone 5)

- `MEDIA_STORAGE_DRIVER=local|s3`
- `local` writes uploads to `public/uploads`
- `s3` requires:
  - `MEDIA_S3_BUCKET`
  - `MEDIA_S3_REGION`
  - `MEDIA_S3_PUBLIC_BASE_URL`
  - optional `MEDIA_S3_ENDPOINT` for R2/MinIO/S3-compatible APIs

Studio media metadata (per upload):

- `assetType`: `image|icon|border|render|background|sticker|logo|banner|product`
- `tags`: comma-separated labels
- `relatedCategory` / `relatedProductKey` link assets to store entities
- `focalX` / `focalY` focal point values in range `0..1`

## Orbis/Tebex

See `.env.example` for required `ORBIS_*` and `TEBEX_*` variables.

## Studio compliance publish guardrails

Configure in `site_settings.store` JSON:

- `complianceMode`: `"warn" | "block"` (default: `"block"`)
- `complianceBlockedPhrases`: `string[]` custom phrase list

When publishing Studio pages:

- editors must acknowledge the compliance checklist
- scanner checks block text against the phrase list
- `block` mode prevents publish on matches; `warn` mode reports matches in-editor

## Database bootstrap

- `DATABASE_URL` is required for all Prisma operations.
- On a fresh environment, run `pnpm db:first-run` to initialize schema and seed data.
