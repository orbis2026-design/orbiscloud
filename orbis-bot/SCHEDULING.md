# orbis-bot Scheduling and Concurrency

- Event loop and async tasks handle HTTP/Discord workloads.
- SQLite access is coordinated through async DB usage patterns.
- Polling loops must remain bounded to avoid queue growth and lock pressure.

## Hop pattern
1. Receive request/event.
2. Perform async validation/storage work.
3. Return lightweight response and queue long-running game actions for agent execution.
