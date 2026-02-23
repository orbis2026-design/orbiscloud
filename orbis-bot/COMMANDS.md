# orbis-bot Interaction Surface

## Discord side
- Link/account workflows.
- Maintenance and administrative control commands.
- Ticket/moderation utilities (if configured).

## API side (consumed by other services)
- Health checks.
- Signed access/link/action routes.
- Action polling and acknowledgement routes for agents.

Operational note: all consumers must use matching keyId/secret and signature timing windows.
