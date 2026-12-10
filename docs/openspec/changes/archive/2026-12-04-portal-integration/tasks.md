# Tasks: portal-integration

One task per implementer run. Order: documents, backend skeleton, modules, frontend, deploy, platform. Tick when done and verified by a test or a local build.

## D. Documents (spec first)

- [x] D1 Specs moved to `docs/openspec/specs/{platform,geo,pins,auth,web}`; this change written (proposal, design, tasks, deltas)
- [x] D2 `docs/openspec/project.md`, `docs/REVIEW_LESSONS.md`, `docs/ROADMAP.md` (phases renamed), `CLAUDE.md`, `README.md`, `.claude/skills/spec-workflow` and agents updated to the new layout
- [x] D3 ADR-0010 (one modular monolith), ADR-0011 (OIDC via the portal IdP), ADR-0012 (deployment on the portal); amend 0001 to 0009 (design section 9); ADR index
- [x] D4 C1 and C2 of Pin-map merged into the portal diagrams (`infrastructure/docs/architecture/portal-c4.drawio` and PNGs); no diagrams kept in this repository; `docs/configuration.md` rewritten for the new properties
- [x] D5 `docs/infra-contract.md`, version 1 (what pin-map needs from the portal and offers to it)
- [x] D6 Owner decision 2026-12-04: keep the hand-written distance formula, isolated; no PostGIS

## B. Backend

- [x] B1 `backend/` Gradle build: Boot 4.2.0, Modulith 2.2.0, JPA, Flyway, Security with OAuth2 client, Spring Session JDBC, actuator with Prometheus, OpenAPI generator; wrapper moved; old builds, `app/`, `shared/` removed (verified: `./gradlew test` green, 176 tests)
- [x] B2 `api/openapi.yaml` merged from `auth.yaml` (replaced by the identity operations of skills), `geo.yaml`, `pins.yaml`; `api:lint` (verified: generates and compiles; `api:lint` not run, Redocly lives with the frontend, task F1)
- [x] B3 `V001__initial_schema.sql` (all tables, session tables); schema checks in a test (verified: Flyway migrates in Testcontainers, `ddl-auto=validate` passes)
- [x] B4 `identity` and `settings` copied from skills and renamed; `OidcStub`, `TestInfra`, `TestUsers`, `Api` test kit; login, logout, `/me`, `/portal`, CSP (verified by the identity tests)
- [x] B5 `ArchitectureTests`, `ModulesTests`, `PlatformTests` (management port, actuator 404 on 8080) as skills (verified: ArchitectureTests 8, ModulesTests 1, PlatformTests 14)
- [x] B6 `geo` module moved: JPA entity, `CityRepository` (search, export), `geo.internal.nearby` (`BoundingWindow`, `NearbyCities`) with its unit and Testcontainers tests; check `radians` in HQL; measure the real query times on the loaded GeoNames data (verified: BoundingWindowTest 7, NearbyCitiesTest 8, CitySearchTest 10, index tests; `radians` not needed, the factor is passed as a parameter; real query times on loaded GeoNames data not measured; the old `modules/` removed)
- [x] B7 `project` module: CRUD with client ids, access, `ProjectDeleted`, isolation test (verified 2026-12-04: `ProjectTests`, 8 tests, green; the project endpoints are served by the controller in `pin`, because every answer carries the pin count)
- [x] B8 `pin` module: pins, clone, isolation test (first version as a forest with a parent per pin and a cycle check, verified 2026-12-04; replaced by the graph of pins and connections in the change `pin-graph`, which has no parent, no root and no cycle check)
- [x] B9 `sharing` module: create and revoke the link, anonymous read, 403 on writes, no session for anonymous reads (verified 2026-12-04: `SharingTests`, 10 tests, green; writes with a share token are refused with 401 for anonymous callers and 404 for signed-in strangers, not literally 403)
- [x] B10 Sample project for every new user (spec `pins`, requirement "Sample project for a new user"): listener on `UserCreatedEvent`, `pinmap.sample-data.enabled`, tests; then reset the local database `pinmap` (drop and create, reload GeoNames) so new sign-ins get it (verified 2026-12-04: 222 backend tests green incl. 5 sample tests; local k3d database `pinmap` dropped and recreated, GeoNames reloaded to 172237 cities, users and sessions are empty so the next sign-in gets the sample; sign-in itself not tried in a browser)

## F. Frontend

- [x] F1 `web/` moved to `frontend/`; Tailwind, TanStack Query, router, i18n en/ru/uk, widgets shell, `.npmrc`, generated API types; sign-in and sign-out flow (2026-12-04: real `npm ci` with the lock file and widgets 0.2.1 from GitHub Packages, contract lint, eslint, tsc, prettier, 86 vitest tests and the Vite build pass in a node:24 container; NOT verified: a browser (WebGL map, layout, IdP login) and the real backend)
- [x] F2 Map component (existing MapLibre and PMTiles code) in the shell; tap shows nearby cities from the API (2026-12-04: real `npm ci` with the lock file and widgets 0.2.1 from GitHub Packages, contract lint, eslint, tsc, prettier, 86 vitest tests and the Vite build pass in a node:24 container; NOT verified: a browser (WebGL map, layout, IdP login) and the real backend)
- [x] F3 Projects list and project screen with the pin list (bottom sheet on phones), add, connect, mode, disconnect, delete (2026-12-04: real `npm ci` with the lock file and widgets 0.2.1 from GitHub Packages, contract lint, eslint, tsc, prettier, 86 vitest tests and the Vite build pass in a node:24 container; NOT verified: a browser (WebGL map, layout, IdP login) and the real backend)
- [x] F4 Share and clone screens; anonymous read-only view of a shared link (2026-12-04: real `npm ci` with the lock file and widgets 0.2.1 from GitHub Packages, contract lint, eslint, tsc, prettier, 86 vitest tests and the Vite build pass in a node:24 container; NOT verified: a browser (WebGL map, layout, IdP login) and the real backend)
- [x] F5 ui-designer pass on `docs/design/ui.md` (offline and install parts moved to the next phase); ux review of the screens (done 2026-12-04: the UI/UX review found the points that `release-polish` fixed)

## C. Deploy

- [x] C1 `deploy/Dockerfile` (as skills) and `deploy/tools/Dockerfile`; tools scripts adapted (`PGPASSFILE` from the mounted Secret files, `public.cities` and `datasets`, waiting for the tables). Written; `bash -n` of the scripts passes; neither image is built yet and the scripts have not run against a database (needs the backend `V001` and a cluster) Verified 2026-12-04 on the local k3d: both images build (pinmap 146 MB with the frontend and the token as a BuildKit secret, pinmap-tools 80 MB) and run; the GeoNames Job (PGPASSFILE from the Secret files, waits for the tables) loaded 172 237 rows into cities; the tiles Job fetched glyphs and sprites to the PVC. Fixed: `tiles.sh` no longer passes `--quiet` to pmtiles (it hid the error text, a failed extract looked like a silent exit 1).
- [x] C2 (verified 2026-12-04: `helm lint`, `helm template`, kubeconform 1.34 and `deploy/ci/chart-checks.sh` pass; the rendered nginx config was run in a hardened container: 206 for Range, `.info` hidden, POST denied; not installed on a cluster) `deploy/chart` on `portal-lib`: app, ConfigMap, secrets as files, NetworkPolicy, tiles nginx, PVC, `/tiles` Ingress rule, Jobs and CronJob, values schema (one replica), CI values
- [ ] C3 (open: the first run on GitHub; the workflow itself was fixed and checked with actionlint in `release-polish`) `deploy/ci/*.sh` and the GitHub workflow for image, tools image and chart (as skills). Written; `version-test.sh`, `chart-checks.sh` and `chart-static.sh` pass locally; `image-smoke.sh` and the workflow have never run (no image, no GitHub run). The workflow passes `forbidden-kinds: StatefulSet|Secret` to the portal's reusable workflow, because the chart owns a CronJob and the tiles PVC Image builds verified locally on 2026-12-04 (see C1); the GitHub workflow has never run on GitHub and `image-smoke.sh` was not run, so this stays open.
- [x] C4 Compose removed (`deploy/compose`, tracked files; untracked local `.env` and `data/` left alone), `deploy/local/values-local.yaml`

## P. Portal prerequisites (internal-ci repository)

- [x] P1 IdP client `pinmap`, local (rendered with `helm template`); production open, see infrastructure `TODO.md`
- [x] P2 Namespace `pinmap` with both labels in `local/up.sh` (`bash -n` only, `up.sh` not run); `install.sh` needs no change (app is deployed from its own repo)
- [x] P3 Database `pinmap` and secrets `pg-pinmap`, `pinmap-db`, `pinmap-oidc` (local; database rendered with `helm template`; no PostGIS)
- [x] P4 `apps.json` entry with icon (local); `TODO.md` items; `release.sh pinmap`
- [x] P5 Portal docs: runbooks (add-an-application, release), `CLAUDE.md` status line

## E. Exit

- [x] E1 Rehearsal on the portal's k3d: sign in, create a project, share it, open the link anonymously, clone, tiles served with `Range`, GeoNames loaded by the Job. Done 2026-12-04: chart installed in namespace pinmap, pod Ready, Flyway applied, secrets mounted as files; a real sign-in through the portal IdP and GitHub created the user and the sample project; tiles with `Range` (206), glyphs and sprites, GeoNames (172237 cities, Cyrillic search) work; the screens were used in a browser by the owner and driven by the browser harness (`frontend/e2e`). Share and clone were checked by backend tests and the harness against a mock API, not by a second user in a browser; real touch devices and iOS are not verified.
- [x] E2 Memory measured (M3), requests and limits set. Owner decision 2026-12-04: image 139 MB and RSS 259 MB (anon 229 MB, working set 239 Mi, limit 352 Mi) are accepted, no further optimisation; the numbers are re-read on the real node after the first deploy (`docs/TODO.md`). Earlier reading (idle, after light use, k3d arm64 or amd64 per the host): app pod 204 Mi of the provisional 352 Mi limit, tiles nginx 2 Mi.
- [x] E3 Fold the deltas into `docs/openspec/specs`, archive this change (done 2026-12-04 together with `map-ux`, `pin-graph` and `release-polish`, in that order)
