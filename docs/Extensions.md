# Extension architecture

Operiq separates application policy from provider integrations. Contributors should implement adapters rather than embed provider-specific requests in authorization or task logic.

## Existing extension boundary

`convex/providers/messaging.ts` defines a server-side outbound text transport interface. `photon.ts` implements it; `convex/messaging.ts` checks the active account link and membership, schedules delivery, and records the outcome. Tests exercise the adapter with fake responses, without a Photon account.

Photon remains the only implemented messaging provider. Inbound verification and channel linking are currently Photon-specific; a full multi-provider registry and generalized provider-aware database identifiers are future work. A new channel must not be enabled until its signed ingress, identity/linking, deduplication and authorization are tested.

## Extension points

| Area | Architecture | Status |
|---|---|---|
| AI models | Provider-independent task draft; OpenAI and Gemini adapters; server-side credentials; existing authorized task mutation | Simple Gemini draft verified in staging, checklist retest pending |
| Transcription | AssemblyAI upload and bounded polling | Optional, live calls pending |
| External tools | Personal Google Calendar free/busy via Composio | Implemented, live OAuth pending |
| Automations | Validated triggers and actions, scoped to teams or employees | Planned |
| Messaging | Outbound text contract | Photon only; inbound not generalized |

Provider adapters must not make authorization decisions, route to arbitrary tenants, manage raw customer credentials in the browser, or execute model-generated actions directly. Read credentials on the server. Keep external network calls outside database transactions. Use typed input/result contracts, stable idempotency keys, explicit failures, mocked provider tests and separate live staging tests.

This is a source-level extension architecture; untrusted third-party plugin loading is not supported.

## AI task drafting

Set `OPERIQ_AI_PROVIDER` to `openai` or `gemini`, `OPERIQ_AI_MODEL` to a compatible model identifier, and `OPERIQ_AI_API_KEY` in the specific Convex deployment. Do not set these as Vite variables. Without all three, drafting is disabled. The project does not select a default model or provision a paid account. Confirm model availability, budget and data handling before connecting a provider.

The model sees only an explicit task description and the selected team's instructions and current time zone, not the database, organization knowledge, identities or external tools. The validated draft can include a recipient name, mode and local deadline. The form matches only one exact roster name. The user reviews the assignment and submits through the normal permission checks. The default team policy also holds AI drafts for manager approval. Gemini is capped across the deployment at 5 requests per minute and 20 per UTC day based on the observed free allowance. All adapters also enforce 5 requests per user per minute, 50 per workspace per UTC day and 100 per deployment per UTC day, with bounded input and output, no automatic retries, and no model-triggered writes. These are request limits, not a guaranteed dollar cap; set provider-side spending limits too. Use synthetic data for staging.

## Voice input

The explicit Transcribe action accepts a browser recording or a private message ID. The backend checks team permission and, for external notes, ownership and active link before downloading via the configured Photon project. It rejects oversized or unsupported audio and sends up to 900,000 bytes to AssemblyAI. Browser recording stops at 60 seconds. The transcription request uses Universal-2 with a 60-second end offset and up to 20 status checks. Failed attempts consume quota. Limits are one request per user per minute, 15 per workspace and 30 per deployment per UTC day. Configure provider-side limits too. Transcripts are editable and never executed as commands.
