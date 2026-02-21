# Project Status (Snapshot)

**Bundle purpose:** a secure, premium, Discord-linked commerce + control plane for Orbis Network.

## Current state
- Storefront-only Tebex fulfillment enforced (`custom.orbis_uuid` required)
- Keyring auth in Cloud with KeyId headers in Velocity + Paper Agent + Storefront
- Discord OAuth in Storefront; user selects linked Minecraft profile
- Action queue pattern in place (servers poll and execute)

## Immediate next priorities
1) Rate limiting + request size caps in Cloud
2) Receipt page (delivery timeline)
3) Dual-key rotation support + rotation playbook
4) Staging environment (dev keys + dev Tebex mapping)

