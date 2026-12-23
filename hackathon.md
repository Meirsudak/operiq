# Hackathon log

- **Project:** Operiq
- **Event:** Build Break
- **What it does:** Team task management and scoped operational knowledge in a shared, realtime workspace, designed for a messaging-based AI operations assistant.
- **Live app:** https://meirsudak.github.io/operiq/
- **Repo:** https://github.com/Meirsudak/operiq
- **Frontend:** Other
- **Convex deployment:** https://animated-grasshopper-883.convex.cloud
- **Components:** none
- **Partner stack:** convex, workos, photon, composio, assemblyai, sentry
- **Convex features:** schema, indexes, queries, mutations, realtime queries, actions, HTTP actions, scheduled functions
- **Auth:** WorkOS
- **AI models:** gemini-helium
- **Started:** 2026-12-22T08:05:42Z
- **Last updated:** 2026-12-23T11:58:50Z

## Partner evidence

- **Convex:** workspace, teams, invitations, task assignment and approval state, scoped knowledge, audit events, realtime UI (`convex/schema.ts`, `convex/workspaces.ts`, `convex/tasks.ts`, `convex/knowledge.ts`, `src/App.tsx`)
- **WorkOS:** AuthKit provider and JWT auth configuration; existing staging session verified, fresh two-user sign-in pending (`src/main.tsx`, `src/ConvexProviderWithAuthKit.tsx`, `convex/auth.config.ts`)

- **Photon:** signed ingress, one-time channel linking, private inbox, task replies and scheduled outbound messages; signed ping verified, device delivery pending (`convex/http.ts`, `convex/messaging.ts`, `convex/providers/photon.ts`, `src/App.tsx`)
- **Composio:** optional per-member Google Calendar free/busy lookup, simulated tests only (`convex/providers/composio.ts`, `convex/integrations.ts`, `src/Connections.tsx`)
- **AssemblyAI:** optional voice transcription with bounded polling, tested with simulated responses only (`convex/providers/voice.ts`, `convex/assistant.ts`, `src/Voice.tsx`)
- **Sentry:** optional staging error reports with fixed categories, synthetic event verified in staging (`convex/providers/sentry.ts`, `convex/integrations.ts`)

## Log

### 2026-12-22 - 05f9c9f

Local development was published together in the GitHub source commit above. Built the first workspace and task management slice with scoped team access, invitations, projects, three assignment modes, task approvals, completion, and a text knowledge base. Created a realtime React dashboard backed by Convex queries and mutations, plus AuthKit wiring. Local build and five automated workflow/authorization tests passed; external messaging, AI model and live deployment are not configured yet.

### 2026-12-22 - 05f9c9f

In the same published source snapshot, added Photon signed webhook verification, deduplication, account linking and opt-out, a private incoming text inbox, and scheduled acknowledgement sending. Seven local automated tests pass, including signature rejection and message isolation. No live Photon account has been connected or delivery verified. Voice transcription and AI task actions remain pending.

### 2026-12-22 - e084a5d

Isolated outbound Photon text delivery behind a typed transport adapter and added tests for mismatched projects, idempotent request construction and provider failures. The build and all ten local tests pass. Added MIT contribution and independent installation documentation; only Photon is implemented, and live provider delivery and app deployment remain unverified.

### 2026-12-22 - 3655711

Configured independent development, staging and production identity environments, fixed sign-in invitation persistence and access token refresh, and added a guarded GitHub Actions staging preview workflow. Lint, build and ten tests passed on the feature branch and staging. The staging backend and frontend deployment succeeded; the public preview loads and redirects to WorkOS. Full sign-in and two-user testing remain pending. Production has not been deployed.

### 2026-12-22 - f62987d

Added an optional AI task-draft action with OpenAI and Gemini adapters, transactional request caps, team authorization and explicit human review before the existing task creation mutation. Model output cannot invoke tools or write tasks directly. Local lint, build and all fifteen tests pass, including invalid output, tenant rejection and rate limiting. No model credentials or identifier configured, no live inference verified; this feature is on a separate feature branch.

### 2026-12-23 - 7bcd5ab

Corrected invitation URLs to respect the frontend deployment base path (including GitHub Pages). Local lint, all fifteen tests and a build using the staging base path pass. End-to-end invite redemption remains to be verified.

### 2026-12-23 - 92d7574

Hardened the Photon 2.0 signed webhook for the staging iMessage test with explicit sender and recipient allowlists, human-only direct text handling, an opt-in reply switch, and a message-specific idempotency key. Local lint, build and sixteen automated tests pass. No live credentials or delivery verified yet.

### 2026-12-23 - 32ed6c6

Connected browser recordings and linked voice notes to reviewed drafts. Added private task replies, scheduled reminders, comments and knowledge review (`convex/tasks.ts`, `convex/messaging.ts`, `convex/knowledge.ts`, `src/App.tsx`). Local lint, build and 25 tests passed. The browser checks used simulated sessions. Live two-person delivery, transcription and model inference still need verification.

### 2026-12-23 - 42add3e

GitHub Actions run 51240258634 passed validation, deployed the isolated staging backend and published the Pages client. Local tests used simulated provider responses. Two authenticated sessions, actual iMessage receipt, voice transcription and model inference still require live verification.

### 2026-12-23 - 4a8b966

Verified [staging deployment 51240824707](https://github.com/Meirsudak/operiq/actions/runs/51240824707) after adding quoted task replies and browser dictation (`convex/messaging.ts`, `src/Voice.tsx`). The published client matched the deployment artifact, reached the WorkOS staging sign-in form and used the isolated Convex backend. The webhook rejected unsigned requests with HTTP 401. Lint, build and 25 tests passed. Browser checks used simulated speech and dashboard sessions at 390 and 1280 pixels. Verified-user sessions, real signed iMessage delivery, AssemblyAI transcription and live model inference remain open.

### 2026-12-23 - 136151f

Added private Calendar authorization, availability checks and disconnect through Composio, plus staging-only Sentry reporting. Local lint, the staging-path build and 32 tests passed. The account operator verified task transitions and persistence in one live session and a signed Photon ping. The two-user device flow, Calendar authorization, Sentry ingestion, model inference and transcription still need live tests.

### 2026-12-23 - 02cdd6e

The operator verified a simple Gemini draft and a synthetic Sentry event in staging. A longer checklist failed twice. Increased the bounded Gemini response budget, classified provider failures without recording prompt content, cleared stale generated fields and added per-member Photon setup guidance. Local lint, build and 40 tests passed. Live checklist retesting, two-device messaging, AssemblyAI transcription and personal Calendar authorization remain open.
