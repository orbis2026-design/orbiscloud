# SCHEDULING

Velocity-link runs on Velocity scheduler contexts:
- Non-blocking async HTTP for link/access/maintenance polling.
- Scheduler hop to proxy thread before player messaging and connection actions.

No legacy Bukkit scheduler API usage is used in this module.
