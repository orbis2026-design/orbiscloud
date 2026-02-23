# orbis-web Execution Model

- Request/response execution on Next.js server runtime.
- Async DB/network operations via Node runtime and Prisma.
- Long-running or high-risk operations should be delegated to Cloud action queue rather than blocking web requests.

## Secret subsystem execution map
- `src/lib/vault.ts` is server-only and executes exclusively in Node server runtime.
- Envelope encryption/decryption occurs within API request handlers and never in client bundles.
- Signature key rotation/revocation APIs run transactional DB updates and emit audit logs in-band.
- Correlation IDs are generated/read per-request and propagated into audit metadata.
