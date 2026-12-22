# Operiq | Technical architecture

**Version:** 1.0 • 2026-12-22 • Proposed architecture, not implemented

## 1. Stack and decisions

| Layer | Choice | Why / Sunday scope |
|---|---|---|
| Web | React, TypeScript, Vite, accessible component primitives | One responsive UI for all roles |
| Backend | Convex TypeScript | Reactive data, transactions, queries, mutations, actions, scheduler, storage, public HTTP endpoints |
| Identity | WorkOS AuthKit + Convex auth | Identity provider; organization membership and application permission rules enforced in Convex |
| Messaging | Photon | iMessage shared line (only after participant initiation); Telegram backup; support one real channel first |
| Audio | AssemblyAI async transcription | Voice note to text; async job with webhook or polling |
| Reasoning | Provider-agnostic server-side LLM adapter | Low-cost model with structured outputs/tool support; choose exact provider/model after user confirms credentials/pricing |
| Integrations | Composio | Shared/personal accounts; optional Google Calendar read-only first |
| Monitoring | Sentry + Convex logs | Optional error capture; scrub PII and payloads; no secrets |
| Knowledge | Convex scoped document records/search | Authorized text retrieval for P0; PDF/vector ingestion later |
| Hosting | Convex static hosting if supported by selected starter, or free static host | Live public URL; no custom domain needed |
| Testing | Vitest, convex-test, browser smoke tests | Authorization and end-to-end path first |

No production deployment, paid subscription or account registration is authorized by this document. Partner choice is proposed; the eventual hackathon log must include only actual source/config evidence.

## 2. Logical architecture

```mermaid
flowchart LR
  U[Web users] --> W[React dashboard]
  W -->|AuthKit identity| C[Convex queries & mutations]
  P[Opted-in iMessage / Telegram users] <--> H[Photon]
  H -->|Signed webhook| I[HTTP ingress]
  I --> J[Deduplicated inbox / job records]
  C --> J
  J --> A[Internal assistant actions]
  A --> V[Scope-filtered context]
  V --> D[(Convex database)]
  A --> L[LLM structured proposal]
  A --> T[AssemblyAI transcription]
  L --> G[Deterministic policy / validation]
  G -->|Approval required| R[Pending approvals]
  C --> R
  R --> G
  G -->|Allowed action| M[Transactional mutation / outbox]
  M --> D
  M --> S[Scheduled outbound delivery]
  S --> H
  S --> E[Composio approved tools]
  D -->|Reactive subscription| W
```

Use one Convex backend per environment (development and production). No separately hosted API, queue, or always-on worker needed for the MVP. External actions perform network calls; queries/mutations handle deterministic database logic. Persist durable job state, attempts and outbox; use scheduled functions for recovery and reminders. Never store plaintext provider credentials in database records.

## 3. Tenant and authorization model

Identity is WorkOS subject mapped to internal user. A user may belong to multiple organizations and teams. The UI sends selected organization ID but the server verifies an active membership. All tenant-owned records carry orgId and references. Implement central helpers:
- requireActor, requireMembership(orgId), requireTeamMembership, assertSameOrg.
- canReadResource(actor, resource), authorize(actor, action, resource, target), resolvePolicy(...), assertInternalJobScope.
- Scope-filtered queries must never return records just because their IDs are known.
- Effective permissions = organization grants/ceilings intersected with team/role and individual restrictions. Explicit deny wins; strongest applicable approval requirement wins. Cross-team delegation checks target eligibility and permission across both teams. Owners only bypass restrictions if the policy explicitly grants that capability, never bypass tenant boundaries.
- Automation and webhook actors derived server-side from verified identity or stored grant; no trust in user/model-supplied member IDs.
- AI config precedence: immutable system guardrails, organization, applicable team, individual preferences. Permission evaluation is independent of prompts.

## 4. Core data model (Convex tables)

All time fields epoch ms UTC; local timezone IANA identifier. Convex IDs for relationships. Validate with schema and explicit foreign-reference ownership checks in mutations. Use bounded queries and paginate. The indexes listed are logical; exact implementation depends on selected libraries.

| Table | Key fields | Indexes / security |
|---|---|---|
| users | authSubject, displayName, createdAt | by_subject |
| organizations | name, slug, ownerMemberId, timezone, status | by_slug |
| memberships | orgId, userId, role, status, timezone, quietHours, preferences | by_org_user, by_user |
| teams | orgId, name, defaultAssignmentMode, settings | by_org |
| teamMembers | orgId, teamId, memberId, role, skills, availability | by_team_member, by_member |
| invites | orgId, tokenHash, role, teamIds, expiresAt, consumedAt | by_tokenHash |
| policies | orgId, scopeType, scopeId, action, effect, approvalRole, version | by_org_scope_action |
| aiConfigs | orgId, scopeType, scopeId, instructions, name, style, locale, version | by_org_scope |
| projects | orgId, teamId, name, description, status, ownerId | by_org_team |
| tasks | orgId, teamId, projectId?, parentTaskId?, title, body, createdBy, mode, priority, dueAt?, status, assigneeId?, version | by_org_team_status, by_org_assignee_status, by_project, by_parent, by_org_due |
| taskOffers | orgId, taskId, memberId, state, expiresAt | by_task_member, by_member_state |
| taskEvents | orgId, taskId, actorId?, kind, before/after summary, timestamp | by_task_time |
| approvals | orgId, requestedBy, teamId?, action, validatedArgs, argsHash, targetVersion?, state, eligibleRole, expiresAt, approvedBy?, executionId? | by_org_state, by_requester |
| conversations | orgId, kind (assistant/direct/channel), title?, teamId?, createdAt | by_org_kind |
| conversationMembers | orgId, conversationId, memberId, role | by_conversation_member, by_member |
| messages | orgId, conversationId, senderMemberId?, kind, body?, storageId?, replyToId?, source, externalMessageId?, createdAt, status | by_conversation_time, by_provider_event |
| channelLinks | orgId, memberId, provider, externalUserId, externalSpaceId, senderLineId, state, linkedAt | by_provider_space, by_member |
| linkChallenges | orgId, memberId, tokenHash, expiresAt, consumedAt | by_tokenHash |
| externalEvents | provider, providerEventId, orgId?, state, receivedAt, attempts, payloadRef? | by_provider_event |
| jobs | orgId, type, sourceId, state, attempt, nextAt, leaseUntil?, idempotencyKey, errorCode? | by_state_next, by_idempotency |
| outbound | orgId, memberId, conversationId, externalSpaceId, messageId, idempotencyKey, providerId?, state, attempts | by_state, by_key, by_providerId |
| knowledge | orgId, scopeType, scopeIds, title, sourceType, content, status, version, createdBy, updatedAt | by_org_scope, search title/content with orgId/filter fields |
| knowledgeRevisions | orgId, knowledgeId, version, diff/content, author, sourceMessageId?, state | by_knowledge_version |
| files | orgId, storageId, contentType, size, resourceType, resourceId, createdBy | by_resource |
| integrations | orgId, scopeType, scopeId, provider, connectedAccountId, allowedActions, status, createdBy | by_org_scope |
| integrationGrants | orgId, integrationId, memberId?/teamId?/role?, allowedActions | by_integration |
| automations | orgId, scopeType, scopeId, createdBy, triggerSpec, actionSpec, timezone, status, nextRunAt | by_org_scope, by_state_next |
| automationRuns | orgId, automationId, scheduledAt, idempotencyKey, state, outcome, attempts | by_automation_time, by_key |
| auditEvents | orgId, actorType, actorId?, action, resourceType, resourceId, decision, result, time, correlationId | by_org_time, by_resource |
| usageCounters | orgId, period, messageCount, modelCalls, estimatedCost | by_org_period |

P0 implement operational tables needed for core flows; direct/channel rows and integration/automation schema may be added only as needed. Do not expose unused models as implemented features. Post-MVP add milestones, dependency edges, recurrence templates, scoped external collaborators and richer audit/retention records.

### Transactional invariants
- Every reference resolves to same org; task parent is same project/team; no self-parent or cycles.
- Create offer rows only for eligible, opted-in candidates for chosen channel. First claim uses a mutation that checks task is still unassigned/open plus offer state; competing mutations cannot produce two assignees.
- An approval contains canonicalized validated arguments, target revision and expiry. Approver must be authorized and policy must still permit action. Mutation consumes approval atomically, commits state and outbox; retries never duplicate.
- External event dedup uses provider/event key in a mutation. For jobs, lease/attempt state prevents concurrent execution. Provider idempotency keys used where documented; ambiguous delivery outcome is reconciled rather than blindly resending.
- Audit event generated by backend, redacted metadata only; prevent normal client editing.

## 5. Backend module layout

```
convex/
  schema.ts
  auth.config.ts
  http.ts
  crons.ts
  lib/{authz,policy,validation,redaction}.ts
  organizations.ts
  membership.ts
  teams.ts
  tasks.ts
  projects.ts
  approvals.ts
  conversations.ts
  knowledge.ts
  ai.ts
  jobs.ts
  externalEvents.ts
  outbound.ts
  integrations.ts
  automations.ts
  audit.ts
  providers/{llm,photon,assemblyai,composio}.ts
src/
  app/
  features/{auth,workspace,tasks,projects,inbox,approvals,knowledge,settings}/
  components/
  lib/
tests/
docs/
hackathon.md
```

Public queries: currentUser, orgsForActor, authorized teams/tasks/projects, task detail, inbox, messages, approval queue, knowledge results, settings.
Public mutations: create workspace/team, invite/join, policy update, project/task CRUD, offer/accept/decline/complete, resolve approval, enqueue assistant message, knowledge propose/review/update. All inputs validated.
Internal queries/mutations: channel resolution, event insert/dedup, context construction, advance jobs, apply typed operation, outbox state and audit, usage counters.
Internal actions: LLM, Photon API, AssemblyAI, Composio, outbound dispatch and retry. Public HTTP: signed Photon ingress, transcription callback if applicable, connector callback if used. Provider signature verification uses exact raw body and documented headers; reject stale/replayed events; no unchecked public action that sends messages.

## 6. End-to-end flow

1. Manager signs in, creates organization/team and invites employee.
2. Each signs in, establishes an opted-in channel by one-time code sent via shared line/bot. External identifier is tied to membership, not guessed from name.
3. Manager sends text or a supported audio attachment. Photon delivers a signed event; HTTP handler authenticates, persists a deduplicated event/job, acknowledges promptly.
4. Worker fetches only expected provider attachment with size/type/time limits. For voice, sends audio to AssemblyAI under explicit consent and records pending transcript. Poll or verify callback; store text and expire raw audio where feasible.
5. Worker builds context filtered by actor's team and knowledge policy, plus a bounded recent conversation and selected task metadata. Run LLM with typed action proposals (draft_task, read_tasks, propose_assign, accept_task, decline_task, complete_task, propose_message, request_clarification, propose_knowledge). Never allow arbitrary code/tool names.
6. Validate arguments, real member/project references, actor authority and policy. For ambiguous recipient/date or cross-team scope, ask. For prohibited action, deny. For approval-required action, persist proposal without sending external assignment; notify authorized approver.
7. Approval or permitted execution makes task state change and outbound job atomically; update dashboard immediately. A provider call happens outside the mutation, uses known channel and idempotency; record queued/sent/delivered/failed distinctly.
8. Employee replies with a task-specific reference (e.g. short code or explicit button/link in supported UI). Use native reply metadata if available. Multiple possible tasks -> clarify. Only authorized employee can change own task. Task and audit update transactionally.
9. Scheduled reminder checks still-open task, policy, opt-in and quiet hours; enqueue once. Dashboard shows outcome.

## 7. AI and knowledge protections

Use explicit typed JSON schema with bounded text, date parsing with actor timezone and resolved IDs. LLM output is a proposal, not authorization. Keep strict allowlist per context and validate again after approval. Separate operations into read (scope filtered), proposal, apply and external effects. All failed model output falls back to clarification, never executes arbitrary text. Never invoke side effects from prompts in knowledge or employee messages. Restrict tokens and tool steps, bound retries, capture anonymized usage.

P0 knowledge access: query organization/team/role/member scopes allowed by membership, bounded keyword/text search with filters and final record ACL validation, then send snippets and source IDs only. Do not use cross-tenant global nearest-neighbor search and post-filter alone. Later separate searchable scopes or combine prefilter and revalidation; version and provenance in results.

## 8. Composio

Composio stores/refreshes linked OAuth credentials. Use stable tenant-qualified actor IDs (orgId:memberId) and a distinct workspace service identity for organization-owned accounts. Team sharing requires explicit integrationGrant and Composio shared connection ACL where used. Backend derives account selection and passes exact connection to the session/tool call; never accept an account ID from model or browser without authorization. Verify callback connection ownership; request limited scopes and require explicit selection for multiple accounts. Revoke grants on removal and revalidate before automations. Sunday stretch: connect a test Google Calendar and query free/busy rather than full private event content. No write unless approved and tested.

## 9. Deployment, limits and reliability

- Develop against a separate Convex dev deployment; only publish after explicit user permission, with secrets managed in deployment config.
- Host static frontend with SPA routing; configure auth callback URLs and signed webhook routes. Use platform-provided URL for Sunday; custom domain optional and naming conflict unresolved.
- Environment variable names only (exact SDK names verified during implementation): WORKOS_CLIENT_ID, WORKOS_API_KEY / applicable auth configuration, VITE_CONVEX_URL (public), PHOTON_API_KEY, PHOTON_WEBHOOK_SECRET, ASSEMBLYAI_API_KEY, LLM_API_KEY, COMPOSIO_API_KEY, SENTRY_DSN (optional). Never commit real env files.
- Separate dev and public demo workspaces, use synthetic data, signed-in demo path or tightly isolated sandbox. Limit upload duration/size and message frequency; daily/model limits per workspace. Disable paid overages. Track actual credit and provider usage; LLM spend hard-capped application-side and provider-side where possible.
- Schedule a small bounded cron for due reminders/recovery. Avoid per-user polling, unbounded scans, duplicate scheduled jobs. Backoff with jitter and maximum retry count; surface failed state and manual retry. Capture privacy-safe correlation IDs and counters.
- Never claim external delivery solely from API success. Redact payloads from traces. No message content in analytics by default.
- Tests: schema/permission helpers, ACL isolation across two organizations and teams, invitation/link code expiry and replay, approval concurrency/replay/revocation, offer concurrency, provider errors and duplicates, voice parsing, quiet hours/timezone, prompt injection fixtures, end-to-end real two-user external message. Typecheck, build, unit tests, live smoke test after authorized deploy.

## 10. Implementation references

- Convex scheduled functions: https://docs.convex.dev/scheduling/scheduled-functions
- Convex HTTP actions: https://docs.convex.dev/functions/http-actions
- Convex pricing: https://www.convex.dev/pricing
- WorkOS AuthKit: https://workos.com/authkit
- Photon send/receive: https://photon.codes/docs/beta/get-started/send-messages and https://photon.codes/docs/beta/get-started/receive-messages
- Photon Telegram: https://photon.codes/docs/beta/get-started/telegram
- Photon shared iMessage: https://photon.codes/docs/beta/messaging/imessage
- AssemblyAI: https://www.assemblyai.com/docs
- Composio authentication and isolation: https://docs.composio.dev/docs/authentication and https://docs.composio.dev/docs/security/token-custody
- Composio pricing: https://composio.dev/pricing/platform
- Build Break: https://buildbreak.sh
