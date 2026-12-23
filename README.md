# Operiq

AI-powered operations workspace for small teams. This is an early Build Break implementation with a live staging preview, not a complete production product.

## Open source and independent installations

Operiq is MIT-licensed. Anyone may use, modify, distribute, and contribute to the source. Each installation should use its own backend, identity configuration, and optional integrations; no account on the maintainer's hosted instance is required. Convex and WorkOS are currently required for the authenticated dashboard; Photon is optional. OpenAI and Gemini task-draft adapters are available but require an explicitly configured model and deployment-specific key. Optional AssemblyAI transcription supports browser recordings and linked Photon voice notes. Optional Composio integration reads personal Google Calendar free/busy. Optional staging-only Sentry reporting sends fixed error categories. See docs/Environments.md for activation and verification. The application code can be independently deployed today; a fully offline, dependency-free distribution is not available.

## Local development
- Fork or clone the public repository: `git clone https://github.com/Meirsudak/operiq.git`, then `cd operiq`.
- Node.js 24 and npm.
- `npm ci`
- `npm run build` and `npm run test:once` work without a live backend.
- `npm run dev:backend` to configure your own Convex development deployment and WorkOS AuthKit environment (follow CLI instructions).
- Configure the public front-end values from `.env.local.example` and run `npm run dev:web`. Never put secrets into VITE_ variables.
- The app shows a setup screen when Convex and authentication are not configured.

Start with the [staging walkthrough](docs/Environments.md#staging-acceptance-walkthrough). See docs/Operiq-PRD.md, docs/Operiq-Architecture.md, docs/Operiq-Sunday-Build-Plan.md and docs/Environments.md.

## Implemented foundation
Workspace membership, team roles/default policy, one-use invitations, projects, tasks with direct/confirm/open assignments, approval records, task completion, team-scoped text knowledge, audit events and a responsive React dashboard. Convex functions have local automated authorization and workflow tests. Photon signed webhook, one-time account linking and private inbox, task commands and reminders are wired with local tests; live WorkOS sign-in redirect verified; full sign-in and Photon delivery still need a smoke test. AI task-draft adapters require configuration; live model calls and audio transcription are not verified.

## Community

Read [CONTRIBUTING.md](CONTRIBUTING.md) to submit improvements, [docs/Extensions.md](docs/Extensions.md) for provider extension points, and [SECURITY.md](SECURITY.md) for private vulnerability reporting. See [LICENSE](LICENSE) for the MIT terms. The package is marked private to prevent accidentally publishing it to npm, not to restrict use of the source.

## Environments
Local development, persistent isolated staging and production. GitHub Actions validates changes and builds a staging-only open-source preview; production deployment is not enabled. Configure deployment-specific secrets and protected environments separately; never promote staging data to production. Review the environment plan in docs/Environments.md.
