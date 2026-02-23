# orbis-velocity-link Changelog

## 2026-02 Build + Signature Troubleshooting
- Synchronized duplicated nested module (`orbis-velocity-link/orbis-velocity-link`) with primary source to eliminate merge/drift conflicts and keep Java/tooling/guardrails aligned.
- Added compile-time guardrail wiring so `forbidLegacySchedulers` is enforced before `compileJava` as well as `check`.
- Added explicit `hmacHex(secret, message)` helper and kept instance `hmacHex(message)` wrapper to prevent method-signature drift regressions during config-signing/signed-request work.
- No behavior change to Signature v2 canonical signing flow; this is a reliability/compatibility hardening fix.

## 2026-02 Documentation Refresh
- Clarified edge-plugin role in full Orbis pipeline.
- Consolidated command/config references for operations.
