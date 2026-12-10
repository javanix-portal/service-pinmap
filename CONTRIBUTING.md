# Contributing

Pin-map is a single-maintainer project and an app of the author's personal portal. Issues and pull requests are welcome;
expect slow replies and a strong preference for small, spec-first changes. By contributing you agree that your work is
licensed under the project's licence, AGPL-3.0-or-later (`LICENSE`).

## How a change is made

1. **Spec first.** Behaviour is written down before it is coded, in `docs/openspec/` (requirements with `SHALL` and
   `WHEN`/`THEN` scenarios). A change lives in `docs/openspec/changes/<id>/` (proposal, design, tasks, spec deltas); when it is
   done its deltas are folded into `docs/openspec/specs/` and the folder is archived. Conventions: `docs/openspec/project.md`.
2. **The contract first.** A REST change starts in `api/openapi.yaml`; server interfaces and TypeScript types are generated
   from it.
3. **Read `docs/REVIEW_LESSONS.md`** before writing code. Rules a machine can check are tests (`ArchitectureTests`,
   `ModulesTests`); the rest is prose.
4. **Tests for every scenario**, including a cross-user test for anything user-owned (another user's data is always 404).
5. Open a pull request against `main` with the template filled in.

## Build and test

Needs Docker (Testcontainers starts a real PostgreSQL), JDK 25 and Node 24.

```
# backend
cd backend && ./gradlew test

# contract
npx --yes @redocly/cli@2.78.0 lint api/openapi.yaml --config api/redocly.yaml

# frontend (see "The widgets package" below for the token)
cd frontend && npm ci
npm run lint && npm run typecheck && npm test -- --run && npm run build

# chart and ops scripts
../internal-ci/scripts/ci/chart-static.sh deploy/chart deploy/chart/ci/values-ci.yaml deploy/ci/chart-checks.sh 'StatefulSet|Secret'
                                   # helm lint and template, kubeconform, the chart's own checks (the portal repositories side by side)
deploy/ci/tools-tests.sh           # the scripts of deploy/tools against a fake network
```

Running the whole app locally uses the portal's k3d cluster (identity provider and PostgreSQL), see `CLAUDE.md` and
`deploy/chart/README.md`. A browser harness for the signed-in screens (an in-memory API mock, real tiles) is in
`frontend/e2e/README.md`.

## The widgets package (`npm ci` needs a token)

The frontend depends on `@javanix-portal/widgets`, published to **GitHub Packages** (`npm.pkg.github.com`). GitHub asks for a
token even for a public package, so `npm ci` and `docker build` need one in the environment variable `NODE_AUTH_TOKEN`
(`frontend/.npmrc` reads it):

1. Create a classic personal access token with the single scope `read:packages` (GitHub, Settings, Developer settings).
2. Keep it out of files in the repository. On macOS, for example, store it in the Keychain once
   (`security add-generic-password -a "$USER" -s npm-github-read -w`, it prompts for the token) and export it when the shell
   starts (`export NODE_AUTH_TOKEN=$(security find-generic-password -a "$USER" -s npm-github-read -w 2>/dev/null)`).
3. Check it: `cd frontend && npm view @javanix-portal/widgets version`.
4. Docker: `docker build -f deploy/Dockerfile --secret id=npm_token,env=NODE_AUTH_TOKEN .` (the token is a BuildKit secret and
   reaches no layer).

Pull requests from forks cannot use the repository's token, so the CI jobs that install the package are skipped for them; the
maintainer runs such a change from a branch in this repository.

## Style

- English in code, docs, specs and commit messages. No emoji in docs and commits.
- Java: constructor injection only, time from a `Clock`, JPA (no native queries, no `JdbcClient`), the one hand-written geo
  formula lives in `geo.internal.nearby`.
- Never commit a secret, a token, a kubeconfig or a local path. Secrets are mounted files, never environment variables.
- Keep GraalVM native compatibility in mind (no native image is built).
