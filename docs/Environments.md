# Operiq environment and Git workflow

Use three isolated environments, a single GitHub repository, and explicit promotion. The Convex development, staging and production deployments have been provisioned; GitHub staging and production environments have branch restrictions and production requires owner approval. WorkOS clients are isolated across all three environments; development and staging callback settings are configured. Staging is deployed, and the landing page and WorkOS-hosted sign-in redirect are verified; a completed sign-in and two-user smoke test remain pending. Independent installations should create equivalent environments under their own accounts.

| Environment | Git       | Convex                                                                | Data/credentials                                                                    |
| ----------- | --------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Development | feature/* | developer-local or personal dev deployment of operiq                  | synthetic data; dev-only keys                                                       |
| Staging     | staging   | separate Convex project operiq-staging, its own persistent deployment | synthetic testers, separate WorkOS instance and Photon channel; staging-scoped keys |
| Production  | main      | separate Convex project operiq, production deployment                 | production-only accounts and secrets                                                |

Use separate frontend hosting targets with their own VITE_CONVEX_URL and WorkOS/AuthKit public client config, and separate webhook URLs. Do not share deploy keys or OAuth accounts across environments; use distinct provider projects where possible. Do not copy production data into staging. Never store API/deploy keys in Git, public logs or VITE_ variables. Use GitHub Environment secrets and required reviewers on production when supported by repo/plan. Protect staging and main with pull requests and passing checks. Changes flow feature branch → staging PR → staging validation → main PR → manually approved production deploy. Never deploy automatically on a pull request. Do not reuse development Convex deployment targeting variables on release runners. The staging workflow validates, builds, checks the expected target URL, deploys the staging backend and publishes a GitHub Pages open-source preview. Production has no deployment workflow enabled until its separate frontend host and approval process are ready.

Setup: create both Convex projects; record intended deployment URLs and configure environment-specific WorkOS callbacks, Photon webhook signing secrets, AssemblyAI/LLM accounts, Composio project and Sentry DSN. Store deployment-specific credentials in Convex and deployment keys in GitHub Environment secrets. Test staging first with two consented synthetic users. Use platform URLs until domain/branding is clarified.

Reference: https://docs.convex.dev/production/overview and https://docs.convex.dev/production/multiple-deployments .

## Photon development setup

Configure `PHOTON_API_KEY`, `PHOTON_PROJECT_ID`, and `PHOTON_WEBHOOK_SECRET` as backend deployment environment variables, not frontend variables. In the project's Photon dashboard, add a signed webhook destination pointing at the development or staging deployment's HTTP origin plus `/webhooks/photon`, subscribe to `message.received` on the documented 2026-07-01 preview API version. Use its own signing secret per environment. For the shared iMessage staging test, the person must assign their own sender in the Photon dashboard. Set backend `PHOTON_TEST_SENDER` to that assigned sender handle and `PHOTON_AGENT_HANDLE` to the assigned Photon number. Both are required for inbound acceptance; other channels and senders are ignored. Set `PHOTON_AUTO_REPLY_ENABLED=true` only after approval for the fixed link acknowledgement. Generate a LINK code from the signed-in Inbox, then send it from the intended opted-in direct chat. A successful link queues an acknowledgement. Send a regular text and confirm it appears in the private Inbox; replying STOP disables the link. See the acceptance walkthrough below for task replies and transcription. Do not use a production line for development testing.

## Staging preview

The open-source development preview uses GitHub Pages, not a commercial hosting endpoint. Use only synthetic data on the preview. GitHub Pages publishes the compiled client publicly; Convex authorization still controls access to backend records. For production choose a dedicated frontend origin, not the shared GitHub Pages origin.

In the repository's staging environment configure `CONVEX_DEPLOY_KEY` as a secret and `EXPECTED_CONVEX_URL`, `VITE_WORKOS_CLIENT_ID`, and `VITE_WORKOS_REDIRECT_URI` as public variables. Configure Pages to use GitHub Actions and restrict the `github-pages` environment to staging. The redirect is the exact preview root, including its trailing slash; WorkOS web origins use only the scheme and hostname. Configure the matching WorkOS client ID in the Convex deployment, not in a production-wide shared setting. GitHub Actions runs tests before deploying, checks the target URL, then publishes the built client without including the deploy key. Forks must configure their own environment variables and secrets before enabling this workflow.

For a manually managed WorkOS development environment, set the matching public `WORKOS_CLIENT_ID` on the Convex deployment and set the public frontend variables in `.env.local`. If the Convex automatic AuthKit provisioning prompt conflicts with an existing account, remove the optional `authKit` block from your local `convex.json` and use the existing WorkOS application; never share an API key in Git. The local callback is `http://localhost:5173/callback`.

## WorkOS management MCP for contributors

The official remote MCP server is `https://mcp.workos.com/mcp`. In a writable Codex installation, use:

```sh
codex mcp add workos --url https://mcp.workos.com/mcp
codex mcp login workos
```

Authenticate to your own WorkOS account and choose the correct environment. See https://workos.com/docs/mcp. The maintainer's current ChatGPT WorkOS connector is authenticated; the managed local Codex config directory is read-only, so the command-line registration has not been persisted here. No OAuth tokens are stored in this repository.

### Staging browser sessions

The hosted sandbox preview sets AuthKit devMode only when VITE_APP_ENV is Staging. This avoids cross-site cookie blocking but stores the sandbox refresh token in browser localStorage. GitHub Pages shares an origin across project sites, so use only test accounts and synthetic data here. Do not enable this flag for production. Production requires a dedicated application origin and a secure WorkOS session setup.

## Staging acceptance walkthrough

1. Use two synthetic accounts and separate browser profiles. In Settings invite an employee and enable approval for employee assignments and AI drafts. Redeem the one-use invitation in the second profile. The Integrations panel shows configuration presence only.
2. In the isolated staging Convex deployment, configure the Photon settings above. Use `PHOTON_SECOND_SENDER` for the second assigned participant. If Photon assigned them a different agent number, set `PHOTON_SECOND_AGENT_HANDLE` to that number; otherwise it defaults to the primary `PHOTON_AGENT_HANDLE`. Both sender/agent pairs are independently allowlisted. Subscribe to signed `message.received` events at `https://animated-grasshopper-883.convex.site/webhooks/photon` with API version 2026-07-01. Each tester initiates the direct chat and sends their own Inbox link code. Relink any pre-upgrade connections to bind the current handles. Set `PHOTON_TASKS_ENABLED=true` only with test participant consent. The separate `PHOTON_AUTO_REPLY_ENABLED` flag controls link acknowledgements. Each tester saves notification hours to enable outbound assignments and overdue reminders. STOP revokes the link.
3. Set `ASSEMBLYAI_API_KEY` and the three model settings in [Extensions](Extensions.md) only after confirming available credits, spending limits and data handling. Use a short synthetic voice note from the linked account or record in New task. Select Transcribe and check the transcript before generating a draft. Choose the exact assignee and confirmation mode. Set a deadline several minutes ahead outside quiet hours. Without providers use a private Inbox note, Use in task, and manual assignment. An employee self-assignment can exercise the approval gate without AI.
4. Check that no offer arrived before approval. Approve the draft in Approvals. Verify assignment on the actual employee device and in the employee Inbox. Reply ACCEPT followed by the printed task code. Check the updated task and history. Wait for one overdue reminder, then reply DONE with that code. Test a bare DONE for clarification and verify another account cannot complete the task. Web Inbox supports the same commands. Confirm the outcome in both profiles. Provider acceptance alone does not establish device receipt.
5. Check a managers-only document is absent for the employee. Propose a team procedure as the employee and publish it as manager. Search for its text and verify the source title. Unlink both test devices and disable the messaging flags at the end of the test.

Use synthetic data only. Inbox contents and task history persist in Convex. Local recordings remain in the browser until submitted. Operiq stores Photon attachment references and fetches audio only on request. Provider retention policies apply. There is no automatic data purge or production retention policy. Existing tasks created before this release have no reply code or scheduled reminder. Use new tasks for this walkthrough.

### Native replies and dictation

An opted-in tester can quote the original Photon assignment or reminder and send ACCEPT, DECLINE, START, BLOCK or DONE. Operiq resolves the provider message ID against the same link, member and connection generation, then checks task access and state. If the parent is unknown or conflicts with the typed code, send a new message with the printed code. Reconnecting invalidates quoted replies to earlier messages.

When AssemblyAI is absent, compatible browsers offer Dictate task. This uses the browser speech service, which may send audio off the device. Type the request or use keyboard dictation when unavailable. Review the captured text before creating a task. Configuration indicators in Settings describe environment variables only.

### Google Calendar through Composio

Use a private staging Google Calendar OAuth2 configuration limited to the Google scope `https://www.googleapis.com/auth/calendar.freebusy`. Confirm the free allowance and disable paid overages before use. In the staging Convex dashboard, set `COMPOSIO_API_KEY` and `COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID`. Do not expose either in the web build.

Each member opens Settings → Connect my calendar → Authorize Google Calendar. Review the requested access and decline broader permissions. Return to Operiq and choose Check my availability. Operiq verifies the connected account against the signed-in workspace membership before requesting the next 24 hours of primary calendar free/busy through the Composio v3.1 proxy. Only the busy intervals reach the client. The link ID and last verification time persist in Convex. No OAuth tokens, event descriptions or availability results are saved in Operiq tables. Recheck to refresh. Disconnect calendar removes the connected account via Composio. If a pending link is lost, disconnect it before reconnecting.

Use two test calendars with different busy times. Confirm each member sees only their own intervals, then disconnect one and verify the other still works. Calendar actions are limited to six per user per minute and 100 connect/check actions per deployment per UTC day. These limits do not guarantee free provider usage.

### Sentry on staging

Set a dedicated hosted `SENTRY_DSN` in the isolated staging Convex deployment only. Reporting is gated by that deployment's cloud URL. Owners can choose Settings → Send synthetic test error, then verify the staging event in Sentry. The test is limited to one event per minute and ten per UTC day. Automatic reporting covers draft, voice, calendar and Photon send failures. Only category, event ID, platform, severity, environment and timestamp are sent. Browser sessions, stack traces, task content, provider replies and identifiers are excluded. Remove the DSN to disable reporting.
