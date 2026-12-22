# Extension architecture

Operiq separates application policy from provider integrations. Contributors should implement adapters rather than embed provider-specific requests in authorization or task logic.

## Existing extension boundary

`convex/providers/messaging.ts` defines a server-side outbound text transport interface. `photon.ts` implements it; `convex/messaging.ts` checks the active account link and membership, schedules delivery, and records the outcome. Tests exercise the adapter with fake responses, without a Photon account.

Photon remains the only implemented provider. Inbound verification and channel linking are currently Photon-specific; a full multi-provider registry and generalized provider-aware database identifiers are future work. A new channel must not be enabled until its signed ingress, identity/linking, deduplication and authorization are tested.

## Planned extension points

| Area | Architecture | Status |
|---|---|---|
| AI models | Structured proposal adapter; server-side model credentials; deterministic permission and approval layer | Planned |
| Transcription | Audio-to-text adapter and bounded jobs | Planned |
| External tools | Company and personal account connections, scoped tool permissions, Composio adapter | Planned |
| Automations | Validated triggers and actions, scoped to teams or employees | Planned |
| Messaging | Outbound text contract | Photon only; inbound not generalized |

Provider adapters must not make authorization decisions, route to arbitrary tenants, manage raw customer credentials in the browser, or execute model-generated actions directly. Read credentials on the server. Keep external network calls outside database transactions. Use typed input/result contracts, stable idempotency keys, explicit failures, mocked provider tests and separate live staging tests.

This is a source-level extension architecture; untrusted third-party plugin loading is not supported.
