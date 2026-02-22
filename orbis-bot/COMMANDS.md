# Commands

- `/link`
  - Checks live link status first.
  - If already linked: confirms, applies configured LP group (best effort), auto-sends to `link_autosend_server` when configured.
  - If not linked: creates link code and starts polling.
- `/survival`
  - Attempts connection to configured `survival_server`.
- `/maintenance`
  - Reads/toggles maintenance mode via Orbis Cloud endpoint (permission-gated).
