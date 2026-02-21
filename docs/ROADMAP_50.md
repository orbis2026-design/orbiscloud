# Orbis 50-Step Roadmap (Features, UX, Security, Ops)

Format: **[Area] Step N: Title**  
Goal → Deliverable → Notes

---

## Phase 1 — Hardening + “Single Truth” Identity (Steps 1–10)

**[Security] Step 1: Keyring everywhere (no legacy)**  
Goal → All callers use KeyId secrets  
Deliverable → `ALLOW_LEGACY_SIG=false` in production; all plugins configured  
Notes → Rotate shared secret out completely.

**[Security] Step 2: Dual-key rotation support**  
Goal → rotate keys without downtime  
Deliverable → keyring accepts `proxy_v2`, `agent_survival_v2`, etc. simultaneously  
Notes → Deprecate old key after 48h.

**[Security] Step 3: Per-key rate limiting**  
Goal → stop abuse and runaway loops  
Deliverable → token bucket per keyId for each endpoint group  
Notes → Keep limits generous for action polling.

**[Security] Step 4: Request body size limits**  
Goal → prevent memory abuse  
Deliverable → middleware cap, higher cap only for Tebex webhook  
Notes → log + drop on violation.

**[Security] Step 5: Strict server binding for poll + ack**  
Goal → agent cannot touch other servers  
Deliverable → enforce both poll *and* ack are bound to the key’s `servers[]`  
Notes → already partially enforced; finish it.

**[Security] Step 6: Signed-storefront-only fulfillment (done)**  
Goal → Tebex store page becomes harmless  
Deliverable → `TEBEX_REQUIRE_CUSTOM_UUID=true` enforced  
Notes → keep a manual admin fulfillment tool if needed.

**[Identity] Step 7: “Linked accounts” canonical endpoint**  
Goal → one authoritative list per Discord user  
Deliverable → `GET /storefront/linked` returns linked MC profiles  
Notes → used by store and by Discord commands.

**[Identity] Step 8: Link status caching**  
Goal → reduce DB hits + improve UX  
Deliverable → short TTL cache per discordId and uuid  
Notes → invalidated on link/unlink.

**[Ops] Step 9: Health + readiness probes**  
Goal → safe restarts and deployments  
Deliverable → `/health`, `/ready`, queue stats summary  
Notes → expose minimal signals.

**[Ops] Step 10: Structured audit log**  
Goal → everything important is traceable  
Deliverable → JSONL log for actions, grants, policy changes, webhook events  
Notes → include keyId + actor discordId/uuid.

---

## Phase 2 — Premium Store UX + “Feels Like a Product” (Steps 11–25)

**[Store UX] Step 11: Real cart with line items and totals (done/partial)**  
Goal → show what’s being bought before checkout  
Deliverable → cart fetches `/baskets/{ident}` and renders items.

**[Store UX] Step 12: Inline identity pill**  
Goal → “Linked as IGN” always visible  
Deliverable → header chip showing selected profile + switch action.

**[Store UX] Step 13: Rank mapping by metadata**  
Goal → stop relying only on naming  
Deliverable → mapping file or Tebex package custom fields  
Notes → reduces operator error.

**[Store UX] Step 14: “One click buy” for top rank**  
Goal → reduce steps for best conversion  
Deliverable → Buy button creates basket+adds item+goes to checkout.

**[Store UX] Step 15: Gift purchases (explicit mode)**  
Goal → allow buying for someone else safely  
Deliverable → gifting flow requires selecting target from a link code or verified uuid  
Notes → never accept raw IGNs without verification.

**[Store UX] Step 16: Receipt page**  
Goal → confirm delivery status  
Deliverable → `/receipt/:order` reads Cloud status and shows delivered/pending.

**[Store UX] Step 17: Delivery timeline**  
Goal → reduce support tickets  
Deliverable → “Webhook received → queued → executed → verified”.

**[Store UX] Step 18: Discount accordion (done)**  
Goal → discounts without clutter  
Deliverable → coupons/giftcards/creator codes in a collapsed section.

**[Store UX] Step 19: Status banner + maintenance awareness**  
Goal → user knows if servers are in maintenance  
Deliverable → uses Cloud `/status/summary`.

**[Design] Step 20: Shared Orbis UI kit between Discord + Store**  
Goal → consistency across mediums  
Deliverable → color tokens + message templates + emojis/icons.

**[Store UX] Step 21: Fast path for returning users**  
Goal → no re-select each visit  
Deliverable → server-side session stores selected uuid.

**[Store UX] Step 22: Multi-profile support (families/alts)**  
Goal → support multiple linked accounts  
Deliverable → profile switcher with safe selection.

**[Store UX] Step 23: Accessibility pass**  
Goal → premium includes accessible  
Deliverable → keyboard focus states, contrast checks, ARIA labels.

**[Perf] Step 24: Listings cache + revalidate**  
Goal → keep store snappy  
Deliverable → server-side cache TTL 60–120s.

**[Perf] Step 25: Observability dashboard (minimal)**  
Goal → see errors before users do  
Deliverable → basic metrics: webhook failures, action backlog, API latency.

---

## Phase 3 — Server Delivery “110% Realized” (Steps 26–40)

**[Delivery] Step 26: Action types unify (proxy + paper)**  
Goal → consistent semantics  
Deliverable → normalized action schema + strict validation.

**[Delivery] Step 27: Idempotent exec on server**  
Goal → avoid double-grants  
Deliverable → server stores executed action IDs (if not already).

**[Delivery] Step 28: LuckPerms grants as first-class**  
Goal → fewer macros  
Deliverable → Cloud can emit structured LP grant actions.

**[Delivery] Step 29: Expiring queued actions**  
Goal → don’t execute stale commands  
Deliverable → action TTL with safe rejection.

**[Delivery] Step 30: Retry strategy**  
Goal → tolerate transient failures  
Deliverable → exponential backoff retries with caps, but keep idempotency.

**[Delivery] Step 31: Server capability negotiation**  
Goal → only send supported actions  
Deliverable → heartbeat includes capabilities; Cloud routes accordingly.

**[Security] Step 32: Command allowlist per server**  
Goal → remove global assumptions  
Deliverable → server-specific allowlist.

**[Ops] Step 33: Maintenance automation**  
Goal → consistent toggling across network  
Deliverable → maintenance state stored centrally; agents honor it.

**[Ops] Step 34: Direct-connect defense-in-depth**  
Goal → prevent bypassing Velocity  
Deliverable → joinGate + firewall + server.properties binding.

**[UX] Step 35: Link flow polish**  
Goal → fewer confused users  
Deliverable → consistent copy, QR code option, auto-detect.

**[Social] Step 36: Party invite UX improvements**  
Goal → less spam, more clarity  
Deliverable → rate-limited invites, clear leader badge, party HUD.

**[Social] Step 37: Friend discovery via Discord**  
Goal → easy friend adds  
Deliverable → `/friend add @discordUser` resolves linked uuid.

**[Security] Step 38: Anti-spam + abuse controls**  
Goal → protect bot and API  
Deliverable → per-discord and per-uuid rate limits.

**[Ops] Step 39: Backups + restore drills**  
Goal → you can recover quickly  
Deliverable → DB backup schedule + restore test steps.

**[Ops] Step 40: Config validation tool**  
Goal → prevent bad deploys  
Deliverable → CLI that validates .env, keyring, and endpoint reachability.

---

## Phase 4 — “Premium Network Product” Finish (Steps 41–50)

**[Design] Step 41: Brand polish pack**  
Goal → everything looks intentional  
Deliverable → consistent gradients, icons, copy tone across all outputs.

**[Store UX] Step 42: Bundles that reduce choice**  
Goal → less browsing  
Deliverable → “Pick 1” bundle flows (cosmetic packs, etc.).

**[Security] Step 43: Secret rotation schedule**  
Goal → routine hygiene  
Deliverable → monthly rotation playbook + automation.

**[Security] Step 44: Scoped admin break-glass**  
Goal → allow emergency actions safely  
Deliverable → separate keyId with narrow scope, time-limited.

**[Ops] Step 45: Incident runbook + alerting**  
Goal → predictable response  
Deliverable → alerts for webhook failures/backlog, auth errors spikes.

**[UX] Step 46: Player-facing status page**  
Goal → reduce “is it down?” questions  
Deliverable → minimal status page, no sensitive detail.

**[UX] Step 47: Purchase support flow**  
Goal → fewer tickets  
Deliverable → “Resend delivery” button gated by identity + audit.

**[Perf] Step 48: Cloud persistence upgrade option**  
Goal → scale if needed  
Deliverable → Postgres migration plan with minimal code churn.

**[Security] Step 49: Integrity checks for binaries**  
Goal → prevent tampering  
Deliverable → checksums and signed releases for plugins.

**[Product] Step 50: Definition of Done (DoD) + QA gates**  
Goal → stable releases only  
Deliverable → release checklist, automated tests, staging verification.



### Folia lane (ongoing)
- Ensure all new server-side code follows `docs/FOLIA_SUPPORT.md`.
- Maintain the OrbisSchedulers wrapper as the single scheduling API.
