# Operiq • Build Break execution record

Updated December 23, 2026. This replaces earlier status notes. Refresh this file from feature/codex-handoff before starting work. Chat transcripts, browser sessions and credentials are not part of Git.

## Where to work

- Use the newest staging source as the baseline. The last verified staging revision was af4b8eba. The handoff branch and main contain older app code. Preserve any uncommitted work and compare changes before integrating. Do not reset an active worktree.
- Live preview https://meirsudak.github.io/operiq/ uses the isolated operiq-staging project at https://animated-grasshopper-883.convex.cloud. GitHub [validation](https://github.com/Meirsudak/operiq/actions/runs/51255080945) and [staging](https://github.com/Meirsudak/operiq/actions/runs/51255080967) succeeded. The revision reports 29 automated tests. Re-run npm ci, npm run test:once, npm run lint and npm run build after changes.
- Read AGENTS.md, docs/Operiq-PRD.md, docs/Operiq-Architecture.md, docs/Operiq-Sunday-Build-Plan.md, docs/Environments.md, docs/Extensions.md and hackathon.md on staging. Follow the installed Convex docs. Submit changes for review against staging. Keep production untouched.
- Target a working demo Sunday Dec 27 at 6 PM New York time. Week 2 closes Sunday at 11:59 PM Pacific (Mon Dec 28 at 2:59 AM New York time). One app per week, solo or two people, public GitHub source, live URL, Convex and at least one partner. Owner handles submission at https://buildbreak.sh/submit. Verify the submitted source actually contains the demo build.

## Division of work

The account operator handles partner credit claims, dashboard keys, consent and private tester identities. Codex owns code, tests, configuration checks, documentation and staging fixes. Never assume browser access or secrets transfer to a cloud task. Check existing configuration before creating anything. Keep credentials, codes, phone numbers, private messages and personal emails out of source, logs and VITE variables. Use synthetic staging data. No charges, paid trials, cards, outbound messages, production deploy or submission without specific authorization.

## Verified live on December 23

- Existing WorkOS session loaded the test workspace and survived reload. Convex persisted two synthetic tasks. One went through create, accept, start, complete and audit. A private Inbox note became a second offer with its own code. ACCEPT and DONE through the web Inbox updated that task and audit history. Fresh sign-in, cross-user testing and real iMessage replies remain open.
- Photon project Operiq already has a 90-day project read/write key and an enabled signed message.received destination at https://animated-grasshopper-883.convex.site/webhooks/photon on 2026-07-01. A signed webhook.ping returned HTTP 204. This verifies signature handling and reachability only. Do not replace the key or destination. CLI sign-in in a previous workspace was unavailable.
- Convex staging settings observed: WORKOS_CLIENT_ID, PHOTON_PROJECT_ID, PHOTON_API_KEY, PHOTON_WEBHOOK_SECRET. Recheck names only before testing. Settings shows incomplete Photon until handles are set.

## Remaining work in priority order

1. Exercise two separate test profiles. Invite an employee, verify single-use redemption, team boundaries, scoped knowledge, manager approval and denial. Confirm fresh WorkOS sign-in, sign-out and invite return path.
2. The operator must use Photon’s free shared iMessage setup, assign consenting testers and obtain each assigned agent number. Set PHOTON_TEST_SENDER and PHOTON_AGENT_HANDLE, then PHOTON_SECOND_SENDER and PHOTON_SECOND_AGENT_HANDLE if different. Each tester texts their own Inbox LINK code first and saves notification hours. PHOTON_AUTO_REPLY_ENABLED and PHOTON_TASKS_ENABLED are independent opt-ins. Verify actual device delivery, quoted and coded ACCEPT, DECLINE, START, BLOCK and DONE, ambiguous replies, duplicate suppression, one overdue reminder, quiet hours and STOP. Keep web Inbox available.
3. AI and transcription adapters exist. Configure staging only after free access, data handling and spend limits are verified. Use OPERIQ_AI_PROVIDER (gemini or openai), OPERIQ_AI_MODEL, OPERIQ_AI_API_KEY and ASSEMBLYAI_API_KEY. AssemblyAI Google sign-in reached the terms screen. Verify activation before assuming access. Test a synthetic short recording, transcript editing, structured draft, manager approval and employee reply. Browser dictation is a separate fallback. No live AI or transcription success yet.
4. Composio developer dashboard is accessible. src/App.tsx currently hardcodes Composio false. Implement per-user OAuth, read-only Google Calendar free/busy with explicit consent, membership checks, disconnect handling and a true readiness check. No calendar authorization yet. Sentry integration remains unverified and absent from the checked frontend entry point and dependencies. Add optional staging-only redacted error reporting and verify a synthetic error without user content.
5. Record real versus simulated evidence in hackathon.md. Report the branch, SHA, tests, live outcomes, remaining operator actions and deployment status. Avoid redoing working features.

## Participant offers

The Build Break welcome email and event FAQ identify three participant offers. Daytona and Anchor Browser coupons were redeemed. Daytona showed $200 total including $100 email verification and $100 coupon. Anchor Browser showed $100 gifted. They are optional services. Photon’s email link goes to https://app.beta.photon.codes/ with no coupon. The dashboard showed only the $15 welcome credit. The $100 event grant is unresolved. Other partner prize credits including Composio and AssemblyAI are for winners. Check ordinary free plans separately. Never publish redemption codes or assume credits can transfer between services.
