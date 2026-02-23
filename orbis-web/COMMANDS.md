# orbis-web Operations

No in-game commands.

Operational actions are performed through:
- Web UI routes and server actions.
- API endpoints consumed by browser/admin clients.
- Background tasks bound to request lifecycle and database operations.

## Auth/OAuth troubleshooting operations
- Verify env injection for `NEXTAUTH_URL`, `DISCORD_CLIENT_ID`, and `DISCORD_CLIENT_SECRET`.
- Verify Discord redirect URL(s):
  - `https://playorbis.org/api/auth/callback/discord` (prod)
  - `http://localhost:3000/api/auth/callback/discord` (dev)
- If session callbacks fail due to optional privilege-session storage drift, app now fails closed (`privilegeActive=false`) instead of crashing.
