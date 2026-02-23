# orbis-paper-agent Commands

- `/orbisagent reload|health|ping`
- `/maintenance [status|on|off|toggle] [reason...]`

Command responses use configurable message templates from `config.yml`.

Operational note: scheduler-sensitive command execution remains on approved Folia contexts (`Global`, `Region`, `Entity`) and must never route through legacy Bukkit scheduler calls.
