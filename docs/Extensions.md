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

### Personal task models

Under Settings → Personal AI, select OpenRouter, OpenAI or Google Gemini, enter a personal key, load the provider's catalog and choose **Use this model**. Use **Refresh models** to reload available options. Model listing checks catalog access only. A particular model may lack chat or JSON support, have no remaining quota or incur provider charges. Use a restricted test key with a spending cap. No automatic retries or fallback to a shared key.

The selected key and model stay in React memory for the current member and team. Disconnect, switch teams, sign out or reload to clear the selection. Operiq passes the key over the authenticated Convex action connection for catalog and draft calls. Do not log action arguments. Database mutations receive only the scope and usage category. The server contacts fixed HTTPS endpoints with redirects disabled. Personal requests omit team instructions and include the user-entered request, time and timezone. Task review, approval and permissions still apply. Each user gets five list requests and five personal draft requests per minute, independent of the deployment's shared AI budget.

For a staging check, use two test profiles, choose different providers and confirm the indicated model before generating a draft. Disconnect one profile and check that the other selection stays active. Confirm a fresh page load returns to the shared model if configured.

### Chat subscriptions and OpenRouter authorization

In **New task → Use my chat subscription**, copy a prompt into a signed-in ChatGPT, Claude, Gemini or Claude Code session. Select a model there and paste the JSON response back. Only title and details are imported. Review them and choose the assignment before submitting. The import runs locally and follows the existing draft approval path. No session cookies, passwords or CLI credentials are requested. Avoid pasting sensitive task data into personal accounts.

**Settings → Personal AI → Sign in with OpenRouter** opens an independent API authorization popup with an S256 PKCE challenge. The static openrouter.html callback uses a random, single-use BroadcastChannel name to return the code to the originating tab. The verifier remains in memory. The browser exchanges the code directly with OpenRouter, then loads the authorized model catalog through the existing personal AI action. Leave Settings open while connecting. The authorization expires locally after three minutes. OpenRouter credits are separate from chat subscription entitlements. Disconnect clears local use. Revoke the provider key in OpenRouter settings to remove its upstream authorization.

For staging, check approval, cancellation, catalog loading and revocation with a limited test account. Do not record secrets or callback URLs. The automated tests use simulated provider responses.
