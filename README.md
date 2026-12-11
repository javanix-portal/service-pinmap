# Pin-map

Pin-map lets a traveler record where they have been, as a thread pulled between pins on a map. A user owns several **projects** (for example, one per trip). A project is a set of **pins** (places) joined by **connections**: a pin can have any number of connections, a connection carries a transport mode (plane, train, car, bus) and has no direction, and the thread may close a loop. Every project has its own colour. A spot without a city (sea, desert) can be pinned too, with a label the user types.

Example: Budapest – Bilbao (plane) – Gorliz (train), and Budapest – Barcelona (plane) – Arenys (car) – Cadaqués (car). Budapest is one pin with two connections. Every new account starts with this trip as a sample project.

Projects can be cloned and edited, and shared read-only through an anonymous link. The web app works on phones and desktops, with the map as the interface (flags, a thread, context menus, undo). Offline use and installation as a PWA are the next phase.

Pin-map is an app of the author's **portal** (the repositories `infrastructure`, `service-rwx`, `service-skills`, `ui-widgets`): sign-in through the portal's identity provider (OIDC), the portal's PostgreSQL (CloudNativePG), k3s with a Helm chart on `portal-lib`, and the shared UI shell `@javanix-portal/widgets`. No map or place service of a third party is called at runtime.

> Status: the first version is complete and runs on the portal's local k3d. The first CI run on GitHub, the production values of the portal (DNS, certificate, sealed secrets) and the first production deploy are open; see [docs/TODO.md](docs/TODO.md).

## Repository layout

```
pinmap/
├─ api/openapi.yaml     the one REST contract (source of the generated code), api/redocly.yaml its lint rules
├─ backend/             one Gradle build: Spring Boot 4.2 modular monolith (Spring Modulith)
├─ frontend/            React, Vite, TypeScript; frontend/e2e is a browser harness for the signed-in screens
├─ deploy/              Dockerfile, chart/ (Helm on portal-lib), tools/ (ops scripts and their image), ci/, local/
├─ docs/                openspec/ (specs, changes and their archive), architecture/decisions/ (ADRs), design/, infra-contract.md
├─ .github/             CI workflow, Renovate config, templates
└─ .claude/             agents and skills
```

Backend modules (`com.javanix.pinmap`): `identity`, `settings`, `geo`, `project`, `pin`, `sharing`. Modules use each other only through their root package and events; `ModulesTests` and `ArchitectureTests` enforce it.

## Building and running

```
cd backend && ./gradlew test                # needs Docker (Testcontainers); `check` adds the scale test
cd frontend && npm ci && npm test -- --run   # npm ci needs a GitHub Packages token, see CONTRIBUTING.md
../internal-ci/scripts/ci/chart-static.sh deploy/chart deploy/chart/ci/values-ci.yaml deploy/ci/chart-checks.sh 'StatefulSet|Secret'   # chart lint, render, kubeconform, its own checks
```

The app image is built with `docker build -f deploy/Dockerfile --secret id=npm_token,env=NODE_AUTH_TOKEN .` and installed with the chart (`deploy/chart/README.md`: install, the ops Jobs for tiles and GeoNames, rerun, uninstall, rollback). Locally it runs on the portal's k3d cluster, which provides the identity provider and PostgreSQL. There is no Docker Compose setup.

## Key decisions

See [docs/architecture/decisions/](docs/architecture/decisions/README.md). Highlights:

- One modular monolith, one database on the portal's PostgreSQL (ADR-0010).
- Identity through the portal IdP, server-side session (ADR-0011); the login, security headers and problem handling come from the portal's shared libraries (`javanix-common-*`, static Maven repository on GitHub Pages).
- Deployment on the portal: Helm chart, tiles, glyphs and sprites from a small nginx with a PVC, tiles and GeoNames loaded by chart Jobs (ADR-0012, ADR-0003).
- Pins and connections form a graph, not a tree (ADR-0005).
- Maps come from self-hosted PMTiles (derived from OpenStreetMap) and GeoNames; no external service at runtime.

## Documentation

- [Specs](docs/openspec/specs/) and [conventions](docs/openspec/project.md), [review lessons](docs/REVIEW_LESSONS.md)
- [Architecture decisions](docs/architecture/decisions/README.md). The C4 diagrams of Pin-map are part of the portal's diagrams in the `infrastructure` repository (`docs/architecture/portal-c4.drawio`), not kept here.
- [Contract with the portal](docs/infra-contract.md), [configuration](docs/configuration.md), [chart](deploy/chart/README.md)
- [UI design](docs/design/ui.md), [roadmap](docs/ROADMAP.md), [open items](docs/TODO.md)
- Database schema: the Flyway migration in `backend/src/main/resources/db/migration/`; REST API: `api/openapi.yaml`
- [Contributing](CONTRIBUTING.md), [Security policy](SECURITY.md)

## License

GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later), see `LICENSE`. The source of the running app is at <https://github.com/davydov-vyacheslav/javanix-pinmap>.
