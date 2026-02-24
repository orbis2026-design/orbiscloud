# orbis-host-agent

Minimal host daemon that exposes signed Orbis control endpoints for service operations.

## Endpoints
- `GET /control/service/{name}/status`
- `POST /control/service/{name}/restart`
- `POST /control/service/{name}/stop`
- `POST /control/service/{name}/disable`

All endpoints require Signature v2 headers and enforce per-service scope:
`control:service:{host}:{service}`.


## Control-plane scope contract

Required scope format for all inbound callers (web direct or cloud proxied):

- `control:service:{host}:{service}`

Contract mapping:

- `web -> host-agent` (direct): web key for `ORBIS_CONTROL_KEY_ID` must include per-host service scopes.
- `cloud -> host-agent` (proxied): cloud key must include the same `control:service:{host}:{service}` scopes for target hosts.

Host-agent now fails closed when keyring scopes are missing and returns actionable 403 errors with the required scope.

## Environment
- `ORBIS_HOST_ID` host identifier used in scope checks (set this in env files).
- `ORBIS_AGENT_HOST_ID` runtime variable currently read by `agent.py` (keep equal to `ORBIS_HOST_ID` for compatibility).
- `ORBIS_AGENT_MODE` `hetzner|kinetic`.
- `ORBIS_KEYRING_JSON` keyring path with key secrets + scopes.
- `ORBIS_SIG_MAX_SKEW_SECONDS` allowed signature clock skew in seconds (default: `90`).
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

- `ORBIS_HOST_ID`
- `ORBIS_AGENT_HOST_ID` (same value as `ORBIS_HOST_ID`)
- `ORBIS_AGENT_MODE` (`hetzner` or `kinetic`)
- `ORBIS_KEYRING_JSON`
- `ORBIS_ALLOWED_SERVICES`

Common optional variables:

- `ORBIS_SIG_MAX_SKEW_SECONDS`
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

Concrete unit example:

```ini
# /etc/systemd/system/orbis-host-agent.service
[Unit]
Description=Orbis Host Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=orbis
Group=orbis
WorkingDirectory=/opt/orbis/host-agent
EnvironmentFile=/etc/orbis/host-agent.env
ExecStart=/opt/orbis/host-agent/.venv/bin/uvicorn agent:APP --host 0.0.0.0 --port 8091
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Enable/start sequence and verification:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now orbis-host-agent.service
sudo systemctl status orbis-host-agent.service --no-pager
```

Recommended `/etc/orbis/host-agent.env` keys:

```dotenv
ORBIS_HOST_ID=prod-eu-1
ORBIS_AGENT_HOST_ID=prod-eu-1
ORBIS_ALLOWED_SERVICES=orbis-cloud.service:systemd,orbis-web:process
ORBIS_KEYRING_JSON=/etc/orbis/keys/host-agent-keyring.json
ORBIS_SIG_MAX_SKEW_SECONDS=90
ORBIS_AGENT_MODE=hetzner
```

Use a reverse proxy/firewall policy so host-agent is only reachable by trusted Orbis control callers.


## Key rotation and dual-key acceptance

`ORBIS_KEYRING_JSON` can contain multiple key IDs simultaneously. This is the supported rotation model:

1. Stage new key alongside old key in keyring JSON (dual acceptance window).
2. Flip web active key to the new `keyId` and validate requests.
3. Revoke old key by removing it from keyring JSON after rollout.

This enables no-downtime key rotation and explicit revocation.
