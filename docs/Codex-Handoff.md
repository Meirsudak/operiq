# Operiq development handoff

Work on feature/codex-handoff. Read AGENTS.md, docs/Operiq-PRD.md, docs/Operiq-Architecture.md, docs/Environments.md and docs/Operiq-Sunday-Build-Plan.md. Continue the existing app. The goal for December 27 is a working manager-to-employee task flow.

## Starting state on December 22

- Local tests passed (16), build and lint passed. Run npm ci, npm run test:once, npm run build and npm run lint in a fresh checkout.
- The GitHub Pages preview is an earlier staging build. Verify branch deployment before live testing. Use the separate operiq-staging project. Keep production untouched.
- Staging has WORKOS_CLIENT_ID, PHOTON_PROJECT_ID, PHOTON_API_KEY and PHOTON_WEBHOOK_SECRET. The 90-day project read/write key and signed message.received destination were created and verified in the dashboards on December 22. Do not recreate them. Live delivery remains unverified. Browser device approval succeeded, but the previous local CLI remained unauthenticated. Credentials and chat history are not part of this checkout.

## Finish in order

1. Verify WorkOS sign-in, refresh and sign-out with two synthetic staging accounts. Test a one-time invitation, manager and employee rights, and tenant isolation.
2. Verify the signed Photon message.received endpoint at the staging HTTP origin plus /webhooks/photon. Use the 2026-07-01 event version. Check PHOTON_API_KEY and PHOTON_WEBHOOK_SECRET in Convex. The owner assigns the shared iMessage line. Configure PHOTON_TEST_SENDER and PHOTON_AGENT_HANDLE. Keep auto-replies off until authorized. Test LINK, duplicate events, unapproved senders, private inbox, and STOP. Current ingress permits one sender. Add a tested allowlist for two participants before the two-person demo.
3. Configure one supported provider using OPERIQ_AI_PROVIDER, OPERIQ_AI_MODEL and OPERIQ_AI_API_KEY. Verify a live structured draft, caps and explicit manager approval. Build AssemblyAI transcription with bounded audio, a text fallback and limited retention.
4. Connect approvals to outbound offers. Route authenticated employee replies to the correct task, clarify ambiguous replies, deduplicate retries, update UI and audit history. Implement quiet-hours-aware reminders. Verify scoped knowledge with source attribution.
5. Run the complete voice-to-task-to-reply scenario on staging. Record actual outcomes and blockers in hackathon.md. Only after the core flow passes, add optional Composio calendar free/busy and privacy-safe Sentry reporting.

Keep secrets in backend settings. Never log credentials or real message contents. Do not spend money, send live messages, deploy to production or submit the project without explicit authorization. Report which checks used mocks and which used live services.

## Deadline and partner offers

Aim for a verified staging demo by Sunday, December 27, 2026 at 6 PM Eastern. The week 2 submission deadline in the build plan is 11:59 PM Pacific that Sunday. The owner handles submission.

The Build Break welcome email lists $100 each in participant credits for Photon, Daytona and Anchor Browser. Daytona and Anchor Browser participant credits were redeemed and verified. Do not create duplicate accounts or redeem them again. Photon showed only the standard welcome grant at inspection. Treat its participant credit as unavailable until confirmed. Other partner prize credits are for winners. Use free plans where available, check existing accounts first, and keep redemption codes private. Do not add payment methods, incur charges, or start auto-renewing trials. The project does not require Daytona or Anchor Browser for the core demo.

## December 23 staging checkpoint

PRs #6 and #7 are deployed to staging at `4a8b966`. The public bundle, isolated backend target, hosted WorkOS sign-in form and unsigned webhook rejection were verified. Signed fixtures and simulated browser sessions passed locally. The updated implementation supports two allowed participants, quoted and coded replies, browser dictation, reviewed drafts, voice notes and scheduled reminders.

Continue with [the staging acceptance walkthrough](Environments.md#staging-acceptance-walkthrough). Reuse the existing Photon key and webhook. Verify the two assigned handles and the operator switches before live delivery. The CLI login codes from this session expired. Do not assume browser or CLI access carries over to another computer. Two verified accounts and provider-backed checks remain outstanding.
