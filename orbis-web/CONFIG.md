# orbis-web Configuration

Typical `.env` categories:
- App/auth (`NEXTAUTH_*`, OAuth credentials).
- Database (`DATABASE_URL`, Prisma).
- Cloud integration (`ORBIS_CLOUD_BASE_URL`, signing credentials).
- Commerce provider tokens/secrets.

Use deployment secret stores for production values; avoid committing runtime env files.
