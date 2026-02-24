# OrbisCloud Configuration Modes

This document defines the two supported Orbis Cloud auth operation modes and the required environment keys for each.

## 1) Operator-token mode (Discord token present in session)

Use this mode for operator-facing workflows where a Discord access token is available and required by operator endpoints.

Mandatory env keys (example values):

| Key | Example value |
| --- | --- |
| `ORBIS_CLOUD_BASE_URL` | `https://cloud.example.net` |
| `ORBIS_STOREFRONT_KEY_ID` | `storefront-prod-v1` |
| `ORBIS_STOREFRONT_SECRET` | `base64:ZmFrZS1zdG9yZWZyb250LXNlY3JldA==` |
| `ORBIS_CONTROL_AGENT_URLS_JSON` | `{"alpha":"https://host-alpha.internal:8443","beta":"https://host-beta.internal:8443"}` |
| `ORBIS_CONTROL_KEY_ID` | `control-prod-v1` |
| `ORBIS_CONTROL_SECRET` | `base64:ZmFrZS1jb250cm9sLXNlY3JldA==` |
| `ORBIS_CONTROL_KEY_SCOPES_JSON` | `["control.agent.invoke","control.agent.read","control.host.direct"]` |
| `ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON` | `["control.host.direct"]` |

## 2) Service-token mode (web→cloud signed only, no Discord bearer)

Use this mode when the web surface calls Cloud exclusively with signed service credentials and no Discord bearer token is present.

Mandatory env keys (example values):

| Key | Example value |
| --- | --- |
| `ORBIS_CLOUD_BASE_URL` | `https://cloud.example.net` |
| `ORBIS_STOREFRONT_KEY_ID` | `storefront-service-v1` |
| `ORBIS_STOREFRONT_SECRET` | `base64:ZmFrZS1zZXJ2aWNlLXN0b3JlZnJvbnQtc2VjcmV0` |
| `ORBIS_CONTROL_AGENT_URLS_JSON` | `{"alpha":"https://host-alpha.internal:8443"}` |
| `ORBIS_CONTROL_KEY_ID` | `control-service-v1` |
| `ORBIS_CONTROL_SECRET` | `base64:ZmFrZS1zZXJ2aWNlLWNvbnRyb2wtc2VjcmV0` |
| `ORBIS_CONTROL_KEY_SCOPES_JSON` | `["control.agent.invoke","control.host.direct"]` |
| `ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON` | `["control.host.direct"]` |

## Troubleshooting

| Error text (example) | Likely cause |
| --- | --- |
| `Missing Discord access token` | Operator endpoint was called while running service-token mode, or the Discord OAuth/session token was not forwarded. |
| `Missing required direct scope: control.host.direct` | `ORBIS_CONTROL_KEY_SCOPES_JSON` is missing `control.host.direct` required by `ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON`. |
| `Unknown host key` / `Unknown host target` | Requested host identifier is not present in `ORBIS_CONTROL_AGENT_URLS_JSON`, or the JSON is invalid. |
