# orbis-web Execution Model

- Request/response execution on Next.js server runtime.
- Async DB/network operations via Node runtime and Prisma.
- Long-running or high-risk operations should be delegated to Cloud action queue rather than blocking web requests.
