# Orbis Tebex Storefront Roadmap

Design principles (non-negotiable)
- Minimal surface area: fewer screens, fewer choices per screen.
- Premium feel via spacing, typography, and disciplined gradients (logo + rank framing only).
- Identity-first: the store should feel *linked* to the network (Discord + MC username), not a detached checkout.
- Reliability > gimmicks: idempotency, retries, and clean failures.

## Phase 0 — Baseline (you are here)
- Next.js app runs locally.
- Brand tokens (Orbis + rank gradients).
- Embedded Tebex checkout page that accepts a basket ident.

## Phase 1 — Real Tebex listings + rank mapping (MVP) ✅
- ✅ Fetch `categories?includePackages=1` and render:
  - Ranks (first)
  - Everything else collapsed under “More”
- ✅ Auto-map rank packages by naming convention:
  - `Rank: Cirrus`, `Rank: Cumulus`, etc.
- ✅ Basket contents page:
  - Fetch `/baskets/{ident}` and show line items + totals
  - Remove item support
- ✅ Checkout handoff:
  - Use basket `links.checkout` or keep embedded checkout
- UX polish:
  - Inline identity banner (“Linked as …”)
  - Toasts for errors instead of alerts

## Phase 2 — Orbis identity + Discord-first flow (premium conversion)
- Replace prompt-based identity with Orbis session:
  - Frontend calls Orbis Cloud: `GET /storefront/me`
  - Response includes: mcUsername, uuid, discordId
- Enforce linking:
  - If not linked, show a single “Link Discord” CTA (deep link to your bot)
- Pass `variable_data.discord_id` on all package adds for Discord deliverables.

## Phase 3 — Coupons, gift cards, creator codes
- ✅ Coupon apply/remove
- ✅ Gift card apply/remove
- ✅ Creator code apply/remove
- UI: single “Discount” accordion in cart (collapsed by default)

## Phase 4 — Webhooks + receipts (trust layer)
- Payment webhooks to Orbis Cloud:
  - payment completed -> entitlement grant + Discord role sync
  - refund/dispute -> revoke
- Receipt page:
  - Show order status + “Delivery pending / delivered”
  - Clear the basket automatically after successful payment

## Phase 5 — Advanced polish (still minimal)
- i18n/currency display improvements
- Bundle builder: “Pick 2 cosmetics” (only if it *reduces* browsing)
- Pricing experiments: A/B card ordering, not UI chaos
- Performance pass: cache listings server-side with short TTL (30-120s)
