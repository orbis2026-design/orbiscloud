# CONFIG

## Message prefix/messages
`config.toml` includes:

```toml
message_prefix = "[Orbis] "

[messages]
players_only = "Players only."
# ...
maintenance_updated = "✅ {server} maintenance is now {state}"
```

Placeholders currently used: `{code}`, `{server}`, `{state}`, `{mode}`.
