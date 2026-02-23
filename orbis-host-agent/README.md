# orbis-host-agent

Minimal host daemon that exposes signed Orbis control endpoints for service operations.

## Endpoints
- `GET /control/service/{name}/status`
- `POST /control/service/{name}/restart`
- `POST /control/service/{name}/stop`
- `POST /control/service/{name}/disable`

All endpoints require Signature v2 headers and enforce per-service scope:
`control:service:{host}:{service}`.

## Environment
- `ORBIS_AGENT_HOST_ID` host identifier used in scope checks.
- `ORBIS_AGENT_MODE` `hetzner|kinetic`.
- `ORBIS_KEYRING_JSON` keyring path with key secrets + scopes.
- `ORBIS_REQUIRE_KEY_ID` default `true`.
- `ORBIS_API_SHARED_SECRET` optional legacy shared secret.
- `ORBIS_ALLOWED_SERVICES` comma-separated `service[:adapter]` allowlist.
- `ORBIS_KINETIC_WRAPPER` script path for kinetic command bridge.

## Run
```bash
pip install -r requirements.txt
uvicorn agent:APP --host 0.0.0.0 --port 8091
```
