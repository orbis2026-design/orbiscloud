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

## Setup guide (development + production)

### 1) Prerequisites

- Python 3.11+
- pip
- A process manager for production (systemd, supervisor, container runtime)

### 2) Install dependencies

```bash
cd orbis-host-agent
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 3) Configure environment

Set these required variables before running:

- `ORBIS_AGENT_HOST_ID`
- `ORBIS_AGENT_MODE` (`hetzner` or `kinetic`)
- `ORBIS_KEYRING_JSON`
- `ORBIS_ALLOWED_SERVICES`

Common optional variables:

- `ORBIS_REQUIRE_KEY_ID`
- `ORBIS_API_SHARED_SECRET`
- `ORBIS_KINETIC_WRAPPER`

### 4) Development run commands

```bash
# from orbis-host-agent/
source .venv/bin/activate
uvicorn agent:APP --host 0.0.0.0 --port 8091 --reload
```

Quick dev check:

```bash
curl -i http://127.0.0.1:8091/health
```

### 5) Production run commands

```bash
# install deps in deployment environment
python -m venv /opt/orbis/host-agent/.venv
/opt/orbis/host-agent/.venv/bin/pip install -r /opt/orbis/host-agent/requirements.txt

# run service
/opt/orbis/host-agent/.venv/bin/uvicorn agent:APP --host 0.0.0.0 --port 8091
```

### 6) Production process example (systemd)

- `ExecStart=/opt/orbis/host-agent/.venv/bin/uvicorn agent:APP --host 0.0.0.0 --port 8091`
- `WorkingDirectory=/opt/orbis/host-agent`
- `EnvironmentFile=/etc/orbis/host-agent.env`
- `Restart=always`

Use a reverse proxy/firewall policy so host-agent is only reachable by trusted Orbis control callers.

