# Operiq | Sunday release plan

**Date:** Tuesday, December 22, 2026 • **Target:** ready Sunday, December 27 at 6 PM ET.

Build Break week 2 closes Sunday Dec 27 at 11:59 PM PT (Monday Dec 28 at 2:59 AM ET). The 6 PM ET operational target leaves a buffer. Official rules: newly started project (not before Dec 14), Convex plus at least one partner, live URL and public GitHub repo, one submission per person/team per week, teams of at most two. Log recommended. Winners Jan 22. Source: https://buildbreak.sh. No commits, pushes, deployment or submission without permission from the builder; these are eventual human-authorized release actions.

## 1. Definition of a Sunday win

A credible demo that functions, not a broad mockup. A manager sends a voice message, AI creates a task and proposes assignment, manager approves, invited employee receives a real message and replies, and the task and audit dashboard update live.

**Critical dependency to test first:** actual two-way Photon access. Try shared iMessage with two assigned, opted-in users; if provisioning or shared-line onboarding is blocked, use Photon Telegram bot (users start chat; no per-message Telegram fee reported in docs). Do not wait for SMS carrier approval. Web inbox and in-app recording keep the core usable if channel audio fails, but disclose limitations.

## 2. Scope board

| ID | Priority | Deliverable | Acceptance / evidence |
|---|---|---|---|
| B01 | P0 | Initialize Convex + React project | manifests, dev app runs, real schema/query |
| B02 | P0 | WorkOS auth, workspace, invite, employee/manager and teams | two users in separate roles; deny cross-org access |
| B03 | P0 | Central permissions and team defaults | forbidden operations fail server-side |
| B04 | P0 | Real tasks, project and simple subtasks | create/list/update in two views; three modes tested |
| B05 | P0 | Dashboard and private web AI inbox | manager approval queue, employee tasks, responsive |
| B06 | P0 | Photon real inbound/outbound | signed event, verified linked member, two real users, status + dedup |
| B07 | P0 | Real voice input / AssemblyAI | real transcript, error fallback, one sample |
| B08 | P0 | LLM typed task proposals and policy approval | one real model proposal, no unauthorized write |
| B09 | P0 | Task reply routing and audit | employee reply transitions correct task; ambiguity clarified |
| B10 | P0 | Built-in reminder | controlled scheduled test, quiet hours, no duplicate |
| B11 | P0 | Basic permissioned knowledge | two distinct scopes, denied read and answer with source |
| B12 | P0 | Regression and security checks | typecheck/build/tests pass, public demo data synthetic |
| B13 | P0 | Hackathon log / demo / live URL | evidence-based log; human-authorized publish/submit |
| B14 | P1 | Direct DMs and relay | two-way in-app, external reply only if tested |
| B15 | P1 | Composio Calendar | real test auth, authorized free/busy read |
| B16 | P1 | Kanban, calendar, channels, simple automation | only after core end-to-end passes |
| B17 | P1 | Sentry | error captured without personal data |
| B18 | P2 | Remaining PRD scope | roadmap, no fake buttons |

If time slips, reduce UI breadth (simpler list/project, basic settings, manual assignment choices and web recording) before dropping the real messaging loop, permission checks or approval. Stretch never blocks shipping P0; no unimplemented integrations in hackathon.md.

## 3. Daily execution

Assumes roughly 28–34 focused build hours with time protected for work cessation from Friday afternoon through Saturday evening, rather than depending on Saturday daytime. Estimates are planning assumptions, not guarantees.

| Day (ET) | Focus | Exit gate |
|---|---|---|
| Tue Dec 22 (6h) | Confirm provider access/credits; prove Photon reply; scaffold, auth, tenant schema, roles, tasks | real signed-in Convex app, successful external echo or choose Telegram |
| Wed Dec 23 (7h) | Task/project/subtask UI, assignment modes, policies, webhook linking, private inbox/outbox | authorized two-user task workflow + signed ingress |
| Thu Dec 24 (7h) | LLM proposals, voice transcript, approval, employee replies, realtime status, audit | full vertical slice with real messages/voice and completed task |
| Fri Dec 25 before Shabbos (4h) | Reminder, scoped knowledge, polish and critical regression | P0 tests and demo repeatable; freeze scope |
| Sat Dec 26 after Shabbos (3h) | Fix regressions, retry delivery; Composio/DM only if gates pass | clean build, reliable demo path |
| Sun Dec 27 (5h) | Authorized deploy/public repo, verify fresh session and URLs, log, record short demo, submit before 6 PM ET | live tested, log verified, owner submits |

### Decision checkpoints

- Tuesday: choose first messaging channel and model provider. If credentials not ready, use web UI first and ask owner to connect Photon; do not present stub as real.
- Wednesday: confirm two linked people and task action. No extra screens until it works.
- Thursday evening: cut any P1 if real voice-to-task-to-reply workflow isn't passing.
- Friday: feature freeze; do not build new backend complexity unless P0 risk resolved.
- Sunday: verify on deployment, not just local dev; if official requirements unmet, communicate that plainly rather than claiming submission readiness.

## 4. Credentials / setup checklist

Builder must confirm accounts and available allowances. Keys belong in secure environment settings, never chat, repository or public log. 

- [ ] Convex account/free development project
- [ ] WorkOS AuthKit development account / app
- [ ] Photon Build Break credits, actual test line or Telegram bot, signing secret
- [ ] Two consenting test accounts and devices
- [ ] AssemblyAI free trial, supported audio example
- [ ] LLM provider/key and hard spending limits (exact model TBD; no assumption of free ChatGPT subscription API)
- [ ] Composio account and test OAuth connection only if stretch
- [ ] Sentry free project only if stretch
- [ ] GitHub repository, public only after owner approves and secrets scan
- [ ] Submit on buildbreak.sh after owner confirms

## 5. Budget and safeguards

| Service | Planning allowance | Cash target |
|---|---|---:|
| Convex | Free tier within hard caps | $0 |
| WorkOS AuthKit | Free eligible authentication features | $0 |
| Photon | Event credits if granted; choose Telegram free messaging fallback | $0 |
| AssemblyAI | Trial credits if eligible | $0 |
| Composio | Hobby free with caps (optional) | $0 |
| Sentry | Free developer tier (optional) | $0 |
| LLM | 100–300 short demo calls, bounded input/output & retries | $0–10 allocation, verify provider rates |
| Domain | Not required; use provided host | $0 |
| Hosting | Free eligible platform configuration | $0 |

Target $0–10 in incremental cash; reserve a maximum proposed $20 with explicit owner approval for expenses. Not guaranteed: credit eligibility, account setup, provider pricing and managed app quotas can change. No paid upgrades by default, no open public unbounded API access. Limit demo requests per user/workspace, audio length, concurrency and retries; estimate spend before calls, stop at caps. For LLM, actual cost = input tokens × rate + output tokens × rate, divided by provider pricing unit. Do not treat ChatGPT plan as API credit. 
Sources: https://www.convex.dev/pricing ; https://workos.com/authkit ; https://buildbreak.sh ; https://photon.codes/docs/beta/get-started/telegram ; https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free ; https://composio.dev/pricing/platform ; https://sentry.io/pricing/

## 6. Demo storyboard (optional short video, not a verified requirement)

0:00–0:15: "Small businesses run on messages. Important tasks disappear in chat." Show manager phone and dashboard.
0:15–0:45: Manager sends real voice message: "Ask Daniel to prepare the delivery checklist by 3 tomorrow; he should confirm."
0:45–1:05: Show transcript, policy-required assignment approval, approve.
1:05–1:35: Employee receives actual Photon message and responds. Dashboard changes immediately.
1:35–2:00: Employee completes task, see status, audit, and authorized knowledge question. Show another team's restricted access if tested.
2:00–2:15: Show stack powering actual workflow, link demo and repo. Use only real tested functionality; distinguish example data from actual events.

## 7. Release checklist

- [ ] All P0 core workflows actually tested on two independent authenticated sessions.
- [ ] Invalid signatures, replayed events, unauthorized requests, cross-company/team data access, duplicate approvals and open offers tested.
- [ ] Model prompt injection and ambiguous commands do not bypass ACLs.
- [ ] Test failure handling and rate limits; no secret/PII leakage in logs, UI or repository.
- [ ] Clean TypeScript build and tests; review mobile and desktop dashboard states.
- [ ] Review repo contents and ignore secrets/dev credentials; no personal data.
- [ ] Read installed Build Break references and generate hackathon.md from source/history only; distinguish planned from shipped, name only proven partners and actual Convex features, no invented dates/URLs/models. No log entry for installing skills alone.
- [ ] Owner approves deployment and actual Git commit/push (earlier instruction prohibits automatic commit/push). Confirm GitHub repo public, live URL open for judges, no real employee data exposed.
- [ ] Submit manually on buildbreak.sh before deadline; do not submit on user's behalf without request.
- [ ] Capture feedback; if no weekly win, improve the same app for subsequent weeks (subject to official rules).

## 8. Naming and domain decision

Working name remains Operiq because chosen by builder. Domain research on Dec 22: operiq.com registered; operiq.ai and operiq.app host actual software companies. Registry returned no .com registration for tryoperiq.com, askoperiq.com, operiqops.com, operiqteam.com and operiqflow.com when queried; availability/price can change and checkout has not been verified. Name collision is significant, especially operiq.app's service operations product. Do not buy a domain before resolving naming conflict. Free host URL is adequate for submission. 
Sources: https://www.operiq.ai/ ; https://operiq.app/ ; https://www.whois.com/whois/operiq.com ; https://rdap.verisign.com/com/v1/
