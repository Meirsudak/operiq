# Hackathon log

- **Project:** Operiq
- **Event:** Build Break
- **What it does:** Team task management and scoped operational knowledge in a shared, realtime workspace, designed for a messaging-based AI operations assistant.
- **Live app:** not deployed
- **Repo:** https://github.com/Meirsudak/operiq
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex, workos, photon
- **Convex features:** schema, indexes, queries, mutations, realtime queries, actions, HTTP actions, scheduled functions
- **Auth:** WorkOS (wired in; live configuration pending)
- **AI models:** none
- **Started:** 2026-12-22T08:05:42Z
- **Last updated:** 2026-12-22T11:01:47Z

## Partner evidence

- **Convex:** workspace, teams, invitations, task assignment and approval state, scoped knowledge, audit events, realtime UI (`convex/schema.ts`, `convex/workspaces.ts`, `convex/tasks.ts`, `convex/knowledge.ts`, `src/App.tsx`)
- **WorkOS:** AuthKit provider and JWT auth configuration, not yet tested against a configured live instance (`src/main.tsx`, `src/ConvexProviderWithAuthKit.tsx`, `convex/auth.config.ts`)

- **Photon:** signed ingress, one-time channel linking, private text inbox and queued acknowledgement; live credentials and delivery verification pending (`convex/http.ts`, `convex/messaging.ts`, `convex/providers/photon.ts`, `src/App.tsx`)

## Log

### 2026-12-22 - 05f9c9f

Local development was published together in the GitHub source commit above. Built the first workspace and task management slice with scoped team access, invitations, projects, three assignment modes, task approvals, completion, and a text knowledge base. Created a realtime React dashboard backed by Convex queries and mutations, plus AuthKit wiring. Local build and five automated workflow/authorization tests passed; external messaging, AI model and live deployment are not configured yet.

### 2026-12-22 - 05f9c9f

In the same published source snapshot, added Photon signed webhook verification, deduplication, account linking and opt-out, a private incoming text inbox, and scheduled acknowledgement sending. Seven local automated tests pass, including signature rejection and message isolation. No live Photon account has been connected or delivery verified. Voice transcription and AI task actions remain pending.

### 2026-12-22 - e084a5d

Isolated outbound Photon text delivery behind a typed transport adapter and added tests for mismatched projects, idempotent request construction and provider failures. The build and all ten local tests pass. Added MIT contribution and independent installation documentation; only Photon is implemented, and live provider delivery and app deployment remain unverified.
