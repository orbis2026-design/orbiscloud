# Configuration

## Media storage (Milestone 5)

- `MEDIA_STORAGE_DRIVER=local|s3`
- `local` writes uploads to `public/uploads`
- `s3` requires:
  - `MEDIA_S3_BUCKET`
  - `MEDIA_S3_REGION`
  - `MEDIA_S3_PUBLIC_BASE_URL`
  - optional `MEDIA_S3_ENDPOINT` for R2/MinIO/S3-compatible APIs

## Orbis/Tebex

See `.env.example` for required `ORBIS_*` and `TEBEX_*` variables.

## Database bootstrap

- `DATABASE_URL` is required for all Prisma operations.
- On a fresh environment, run `pnpm db:first-run` to initialize schema and seed data.
