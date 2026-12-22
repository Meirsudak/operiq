# Contributing to Operiq

Operiq welcomes bug reports, documentation improvements, additional integrations, and feature contributions. Contributions are licensed under the project's MIT license.

## Get started

1. Fork this repository and clone your fork. Read [the README](README.md).
2. Use Node.js 24 and run `npm ci`.
3. Create a topic branch. Use your own development Convex project and AuthKit configuration; never use the project's staging or production credentials.
4. Run `npm run build` and `npm run test:once` before opening a pull request.
5. Open a PR against `staging` with the change, the rationale, tests, and any configuration or migration instructions. Maintainers promote verified changes to `main`.

Use synthetic data for tests. Small, focused PRs are easiest to review. Discuss larger schema or permission changes in an issue first.

## Extending Operiq

- UI: `src/`; keep the dashboard responsive and accessible.
- Backend: `convex/`; validate input and enforce organization/team/employee rules on the server.
- Provider adapters: `convex/providers/`; see [extension architecture](docs/Extensions.md).
- Tests: `tests/`; include negative authorization tests, especially cross-company data access.

Never submit real credentials, customer information, private webhook payloads or production data in a PR, issue, test fixture, or public log. Do not bypass authorization to make a demo work. Use [SECURITY.md](SECURITY.md) for vulnerabilities.
