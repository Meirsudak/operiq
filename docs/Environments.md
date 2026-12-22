# Operiq environment and Git workflow

Use three isolated environments, a single GitHub repository, and explicit promotion. The Convex development, staging and production deployments have been provisioned; GitHub staging and production environments have branch restrictions and production requires owner approval. App deployment and provider credentials are not yet verified. Independent installations should create equivalent environments under their own accounts.

| Environment | Git | Convex | Data/credentials |
|---|---|---|---|
| Development | feature/* | developer-local or personal dev deployment of operiq | synthetic data; dev-only keys |
| Staging | staging | separate Convex project operiq-staging, its own persistent deployment | synthetic testers, separate WorkOS instance and Photon channel; staging-scoped keys |
| Production | main | separate Convex project operiq, production deployment | production-only accounts and secrets |

Use separate frontend hosting targets with their own VITE_CONVEX_URL and WorkOS/AuthKit public client config, and separate webhook URLs. Do not share deploy keys or OAuth accounts across environments; use distinct provider projects where possible. Do not copy production data into staging. Never store API/deploy keys in Git, public logs or VITE_ variables. Use GitHub Environment secrets and required reviewers on production when supported by repo/plan. Protect staging and main with pull requests and passing checks. Changes flow feature branch → staging PR → staging validation → main PR → manually approved production deploy. Never deploy automatically on a pull request. Do not reuse development Convex deployment targeting variables on release runners. Current workflows only validate; release workflows are intentionally disabled until target credentials/hosting are configured and tested.

Setup: create both Convex projects; record intended deployment URLs and configure environment-specific WorkOS callbacks, Photon webhook signing secrets, AssemblyAI/LLM accounts, Composio project and Sentry DSN. Store deployment-specific credentials in Convex and deployment keys in GitHub Environment secrets. Test staging first with two consented synthetic users. Use platform URLs until domain/branding is clarified.

Reference: https://docs.convex.dev/production/overview and https://docs.convex.dev/production/multiple-deployments .

## Photon development setup

Configure `PHOTON_API_KEY`, `PHOTON_PROJECT_ID`, and `PHOTON_WEBHOOK_SECRET` as backend deployment environment variables, not frontend variables. In the project's Photon dashboard, add a signed webhook destination pointing at the development or staging deployment's HTTP origin plus `/webhooks/photon`, subscribe to `message.received` on the documented 2026-07-01 preview API version. Use its own signing secret per environment. Generate a LINK code from the signed-in Inbox, then send it from the intended opted-in direct chat. A successful link queues an acknowledgement. Send a regular text and confirm it appears in the private Inbox; replying STOP disables the link. This is an initial transport slice, not yet AI, voice transcription, or live delivery-tested. Do not use a production line for development testing.
