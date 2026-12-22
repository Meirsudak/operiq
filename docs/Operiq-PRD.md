# Operiq | Product Requirements Document

**Version:** 1.0 • **Date:** 2026-12-22 • **Status:** proposed, ready for implementation review  
**Event:** Build Break • **Target release:** Sunday, December 27, 2026 (New York)  
**Working brand:** Operiq — Your business, in sync.

> Operiq is a working name, not a cleared brand. operiq.ai and operiq.app are occupied by existing software businesses, including an operations platform. Do not purchase a domain or invest in permanent branding before a name review.

## 1. Product vision

Operiq is an AI-powered operations manager for small businesses with roughly 2–50 employees. It combines team task management, internal communication, operational knowledge and integrations in a workspace accessible by web dashboard and everyday messaging. A manager can speak an instruction into a phone; the assistant turns it into actionable work, applies the company's rules, coordinates people, follows up and keeps the workspace up to date. Employees can perform routine operations entirely through messaging or optionally use their own dashboard.

The product is a semi-autonomous assistant, not an autonomous employer. Its permitted actions are explicit, bounded, reversible where feasible, traceable and subject to human approval when required. It must not make employment, compensation, disciplinary or similarly sensitive decisions.

## 2. Users and jobs to be done

| Persona | Primary job | Success |
|---|---|---|
| Business owner | Set up a workspace with governance and visibility | Knows what needs attention across teams |
| Manager | Turn verbal instructions into delegated work | Less time coordinating and chasing tasks |
| Employee | Know what to do and communicate progress | Can act without learning another app |
| External collaborator | Complete a specific assignment | Access only to the relevant task/conversation |

Initial users: service businesses and small office/field teams. Avoid vertical-specific compliance claims and high-stakes production use until suitable controls exist.

## 3. Outcomes and metrics

- First organization, team and task created within five minutes of signing in (pilot target, not measured).
- First real external message successfully processed within ten minutes of connecting a supported channel (pilot target).
- A manager can create, approve, delegate, track and close work without entering duplicate data.
- An invited employee can view, accept or decline and complete assignments from a supported messaging channel.
- All consequential AI operations have a recorded actor, input reference, policy decision, state transition and outcome.
- Pilot metrics: activation, tasks created, accepted/completed, elapsed time to acceptance, overdue tasks, approval latency, successful/failed message deliveries, AI execution errors and cost per workspace. Do not infer personal performance from private conversations.

## 4. Priority definitions

P0 = Sunday release gate. P1 = stretch if P0 is verified. P2 = post-hackathon roadmap. P0 is intentionally a vertical slice, not the complete product. Unsupported workflows must be clearly labeled or omitted, not presented as working.

## 5. Workspace, identity and permissions

**P0:** Sign in, create/select organizations, invite users with expiring one-time links, accept membership, add teams, assign owner/manager/employee roles and team memberships. Each employee can belong to multiple teams. Every server operation checks organization membership and action/resource access. Owners control defaults; authorized team administrators may select stricter team policies and organization-approved overrides. Cross-team delegation must be permitted by both source and destination policy. A deny or mandatory approval requirement cannot be weakened by a lower layer. Provide a simple permission matrix and policy audit history.

**P1:** External collaborators with task-scoped grants; custom roles and finer individual exceptions; enhanced invitation QR codes.

**P2:** Enterprise identity lifecycle, complex role templates, org hierarchy and account administration.

Permission domains: task read/create/assign/accept/complete/deadline/delete; team and member administration; messaging send/read and cross-team contact; knowledge read/write/approve; integration read/write/use; automation create/execute; AI configuration; reporting and audit access.

## 6. Tasks and projects

**P0:** Project list, project detail, single-level subtasks, task title/description, status, team, assignee, priority, due date/timezone, source, assignment mode, history and comments. Task states: draft, open, awaiting approval, offered, assigned, in progress, blocked, completed, cancelled. Keep approval and assignment state separately. Implement three modes: mandatory (authorized direct assignment), accept/decline (explicit response), open offer (first eligible claim, transactionally exclusive). Managers receive declines/blocks; no silent reassignment. Direct assignment by name and AI suggestion based on known team and task context; do not claim availability/skills inference if data is absent. Employees see their own tasks and only authorized team projects. Manager dashboard shows their team's work. Edit deadlines and destructive actions through rules/approval.

**P1:** Kanban view, simple calendar, richer assignment suggestions using declared skills, working hours and workload, attachments.

**P2:** Milestones, dependencies with cycle prevention, recurring task templates, advanced project planning, timeline, bulk actions, exports.

### Core task acceptance criteria
- A manager voice/text instruction proposes a validated task with explicit recipient, due date and mode; ambiguous critical fields prompt clarification.
- Approval requirement creates a pending approval before assignment or outbound notification.
- An employee's valid acceptance/completion changes the task in real time on both authorized dashboards.
- Concurrent eligible claims yield only one winner; duplicate messages do not repeat transitions.
- An unauthorized cross-team request is rejected even if the LLM suggests it.
- Overdue reminders occur once per scheduled run and respect quiet hours and completion state.

## 7. Messaging

**P0:** Private assistant conversation in dashboard; one functioning external two-way Photon channel (test iMessage first if available; Telegram is backup). Verify sender identity and link their channel to their authenticated membership using a short-lived one-time code. Inbound text and voice, assistant replies, action confirmations, task notifications and reply-to-task routing. Store conversation and message status, not raw secrets. Map external replies to known context; if uncertain ask which task. People must opt in/message first on shared lines. No unsolicited messaging to arbitrary contacts. Honor opt-out and quiet hours where applicable. Provide a dashboard-only path when channel unlinked.

**P1:** Employee DMs with synchronized history and external relay (explicit sender and reply routing); team/private channels and mentions, basic attachments. Only members see channel content. Dashboard DMs can be shipped before external relay; never fake relayed delivery.

**P2:** More external channels (WhatsApp/SMS), robust group routing, delivery analytics, branching conversation workflows, live voice calls. SMS may require approved US carrier registration; defer rather than block Sunday.

Private conversations are private from peer employees and not routinely exposed to managers; managers see permitted task/operational events. Owners must disclose any organizational retention/access policies. Personal preference data stays private; availability sharing exposes status rather than sensitive reasons. Provide a transparent privacy notice and account unlink path.

## 8. AI assistant and approvals

**P0:** One assistant per workspace context per employee conversation. Input: authenticated actor, current organization/team, access-filtered context, company/team instructions and user preferences. Actions are typed proposals validated against server-side policy. Present pending approvals to authorized decision-makers through dashboard; authorized approvals are exact-action, expiring, single-use and auditable, followed by permission recheck. Do not let the model execute arbitrary commands, define permissions or invent recipients. Ask questions when uncertain. Reply with what actually occurred, distinguishing proposed, pending, executed and failed.
Default: create tasks, routine status changes, internal reminders and reports automatic if allowed; assignment, deadline changes, deletion and external communication require approval unless policy explicitly allows the action. Deletion should be soft-delete in early releases.

**P1:** Editable team/individual assistant names, style, language, working hours, escalation rules and role-based tool policies. P0 supports the minimum company/team instructions, simple employee preference and action policies.

**P2:** Rich assistant personas, memory controls, contextual language/preferences and advanced workflow tools.

Instruction precedence: system/security rules > organization governance > authorized team settings > individual preferences > message/document content. Instructions cannot grant capabilities. If multiple team contexts conflict, ask the actor to select context and apply the most restrictive relevant policy.

## 9. Knowledge base

**P0:** Create/upload plain text or pasted procedures, title, source, visibility scope (organization, team, role, individual), read-permission enforcement, version and status. Permissions applied before retrieval and rechecked for every cited item. Basic authorized keyword/text retrieval with bounded snippets; answer with links/titles to sources, admit missing knowledge. Manager approval or automatic learning settings per organization/team/employee; P0 supports explicit proposed knowledge updates and authorized review, not silent automatic extraction.
**P1:** PDF extraction, website import, approved learned facts, richer document version history.
**P2:** DOCX/XLSX, connectors, hybrid search/embeddings, ingestion jobs, semantic retrieval across authorized scopes, conflict handling and knowledge indexing/audits.

Employees can submit proposed procedures if permitted. Automatic saves require explicit write authority and policy enabled; otherwise route for approval or deny. Employee conversations and external tool input are untrusted content, never authoritative policies. Preserve source and time; conflicting versions require review. Never send all documents to an LLM merely to filter results after retrieval.

## 10. Integrations

**P0:** Integration settings data model and interface, with at least one genuine low-risk Composio connection if the core messaging demo passes early. If not, it remains P1 and the UI clearly says not connected. 
**P1:** Google Calendar (free/busy read) and one other suitable service, connected at personal or organization level; team scope uses explicit sharing grants. Stable tenant-scoped connection identity, encrypted credential handling via Composio, policy-configured allowed actions and explicit account selection. Shared account does not imply all employees can use it. Personal calendar events or email bodies must not leak to managers.
**P2:** Drive/OneDrive knowledge sync, Gmail/Outlook, CRM, webhooks, custom APIs, connector triggers, per-tool scopes and revocation. Start with read-only; sending email, creating meetings or modifying CRM records can require authorization and approval.

## 11. Automations

**P0:** Built-in scheduled overdue reminder, respects per-team policy and employee quiet hours. Persist execution and retry history.
**P1:** Simple natural-language setup for one validated recurring job (daily personal priorities or team briefing). Scope organization/team/individual; use explicit trigger/action fields and preview before activation.
**P2:** Workflow builder, message/email/task/deadline/webhook triggers, multi-step conditions, pause/resume, run history, retry limits, concurrency control, cost caps, secret-safe logs and controlled connector writes. Run as the current authorized creator or explicitly granted service identity, rechecking permissions each run. No arbitrary code execution.

## 12. Navigation and experience

Desktop app: Overview, My work, Projects, Inbox, Knowledge, Automations, Settings. Management sections: Teams, Members, AI policies, Integrations, Approvals, Audit. Employee navigation is smaller and permission-aware. Hide unfinished sections or explicitly mark read-only previews. Responsive mobile web: quick access to tasks, conversation, notifications and approvals. Accessibility: keyboard support, visible focus, large touch targets, contrast, readable status text beyond color, clear empty/error/loading states. Design: warm white, deep navy, teal accent. Avoid permanent brand assets until naming review.

## 13. Security, privacy and reliability

- Tenant isolation and server-derived identity; deny by default; membership checked on every read and write, including subscriptions.
- Public demo uses synthetic organizations and people only; real pilot users opt in. No credentials, personal records, phone numbers, emails or private data in Git or hackathon log.
- Verify signed webhooks, reject invalid/replayed events, deduplicate and throttle. Link phone/channel identity via authenticated challenge; no sender identity inferred from display name.
- Keep credentials in platform secret configuration; never expose in frontend or logs. Limit attachment types/size, retention, downloaded URLs and processing.
- Minimize external model inputs; treat prompts, docs, incoming messages and connector results as untrusted. Validate typed tool arguments and enforce server permissions for all actions.
- No destructive, financial, HR or sensitive external actions by default. Human confirmation where applicable, explicit recipient resolution, do not imply private communications are invisible under all company policies.
- Enforce budget and message/LLM rate limits per workspace. Retain auditable state transitions; manual retry for unresolved outbound outcomes. Do not report delivery before provider status confirms it.
- P0 tests: tenant isolation, team policies, task transition authorization, competing offers, approval replay, webhook validation/replay, message routing, knowledge ACL, assistant tool rejection, failed provider and rate limits. 
- Document data retention/export/delete, notification settings and incident process before production rollout. No claim of regulatory compliance.

## 14. Out of scope for Sunday

Full Slack replacement, general automation builder, production SMS onboarding, native mobile apps, enterprise SSO, billing, complex calendar syncing, full document RAG, live calls, elaborate analytics, production-scale load, AI-based employment judgments and autonomous financial operations. Future architecture must not force Sunday implementation of these items.

## 15. Release acceptance

One end-to-end real voice/message → parsed task → policy approval → notified employee → actual employee reply → completed task → realtime UI and audit trail. Two independent employee sessions validate isolation. A public demo URL with accessible instructions, synthetic data and a separate safe review path; public repository without secrets; factual hackathon.md (only after code evidence exists). If external service fails, demonstrate honest web fallback but flag the missing release gate and prioritize restoring real messaging. No fake integration, seeded demo presented as live, or unverified claim. 

See Operiq-Architecture.md and Operiq-Sunday-Build-Plan.md for implementation and schedule.
