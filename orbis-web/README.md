# orbis-web

Next.js storefront + admin UI for Orbis network operations.

## Role in the stack
- Player-facing webstore and account features.
- Admin/studio tooling.
- Signed integration calls into Orbis Cloud.

## Cohesion notes
When correctly configured, orbis-web provides commerce/control UX while Cloud + plugins enforce and execute game-side effects.


### Admin Config Control
Use `/admin/control/config` to compare desired bundle versions with node-reported applied versions/hashes.
