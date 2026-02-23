# orbis-velocity-link Commands

- `/link`: link flow and status confirmation.
- `/survival`: connect player to configured backend server.
- `/maintenance [status|on|off|toggle] [server] [reason...]`: maintenance controls (permission-gated).

Operational note: command behavior depends on signed Cloud API responses; if auth fails, verify `key_id/shared_secret`, base URL, and signature skew settings end-to-end.
