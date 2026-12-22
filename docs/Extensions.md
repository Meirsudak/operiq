# Extension architecture

Operiq separates application policy from provider integrations. Contributors should implement adapters rather than embed provider-specific requests in authorization or task logic.

## Existing extension boundary

`convex/providers/messaging.ts` defines a server-side outbound text transport interface. `photon.ts` implements it; `convex/messaging.ts` checks the active account link and membership, schedules delivery, and records the outcome. Tests exercise the adapter with fake responses, without a Photon account.

Photon remains the only implemented provider. Inbound verification and channel linking are currently Photon-specific; a full multi-provider registry and generalized provider-aware database identifiers are future work. A new channel must not be enabled until its signed ingress, identity/linking, deduplication and authorization are tested.

## Planned extension points

| Area | Architecture | Status |
|---|---|---|
| AI models | Provider-independent task draft; OpenAI and Gemini adapters; server-side credentials; existing authorized task mutation | Draft-only slice implemented, live calls pending |
| Transcription | Audio-to-text adapter and bounded jobs | Planned |
| External tools | Company and personal account connections, scoped tool permissions, Composio adapter | Planned |
| Automations | Validated triggers and actions, scoped to teams or employees | Planned |
| Messaging | Outbound text contract | Photon only; inbound not generalized |

Provider adapters must not make authorization decisions, route to arbitrary tenants, manage raw customer credentials in the browser, or execute model-generated actions directly. Read credentials on the server. Keep external network calls outside database transactions. Use typed input/result contracts, stable idempotency keys, explicit failures, mocked provider tests and separate live staging tests.

This is a source-level extension architecture; untrusted third-party plugin loading is not supported.

## AI task drafting

Set `OPERIQ_AI_PROVIDER` to `openai` or `gemini`, `OPERIQ_AI_MODEL` to a compatible model identifier, and `OPERIQ_AI_API_KEY` in the specific Convex deployment. Do not set these as Vite variables. Without all three, drafting is disabled. The project does not select a default model or provision a paid account. Confirm model availability, budget and data handling before connecting a provider.

The model sees only an explicit task description and the selected team's instructions, not the database, organization knowledge, identities or external tools. It returns an independently validated title and details; the human must select the assignee and create the task through the normal permission-checked flow. Requests are capped at 5 per user per minute and 100 per deployment per UTC day, with bounded input and output, no automatic retries, and no model-triggered writes. These are request limits, not a guaranteed dollar cap; set provider-side spending limits too. Use synthetic data for staging.
