# orbis-paper-agent Configuration

Key settings in `config.yml`:
- Connection/auth: `apiBaseUrl`, `keyId`, `sharedSecret`, `serverName`.
- Throughput: `pollSeconds`, `maxActionsPerPoll`, heartbeat interval.
- Safety: command allowlist/denylist, macro registry, throttle queue.
- Access control: join gate and whitelist API options.

## Signed config bundle
- `configSigningKeyId`, `configSigningSecret`
- `configEndpoints.bundlePath`, `configEndpoints.reportAppliedPath`
- `configRefreshSeconds`, `configRefreshJitterSeconds`

## Folia discipline note
Configuration-driven actions that mutate entities/regions must hop into `Entity`/`Region` context via `OrbisSchedulers`; async config fetch/validation must stay async.
