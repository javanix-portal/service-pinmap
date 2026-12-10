# TODO

Open items that are not part of an open change's tasks. Decisions are not re-litigated without reasons. Ticked items are kept for a while as a record of what the pre-publication run closed (2026-12-04).

## Before the first push and the first deploy

- [ ] **First CI run on GitHub** (never ran): `openapi`, `backend`, `frontend`, `image` with the smoke test (`scripts/ci/image-smoke.sh` of the internal-ci repository), `tools-image` (shellcheck and script tests), `static` (chart-static.yml, called by the reusable `app-ci.yml`), and the release job that publishes the image, the tools image and the OCI chart. Expect a few iterations; run it on a branch or a pull request before the first tag.
- [ ] **Repository settings** after the first push: the default branch is `main` (the empty repository was created with `master`), branch protection on `main` with the required checks, no force-push, secret scanning and push protection, Dependabot alerts; after the first publication make the packages `pinmap`, `pinmap-tools` and `charts/pinmap` public and give the repository write access to each; give the repository read access to the widgets package for Actions (otherwise `npm ci` in CI gets 401).
- [ ] **One commit of the new layout.** The old "initial commit" holds the standalone layout and was never published: keep it on a local branch `backup-standalone` and publish one commit of the current tree. Before it: `git add -A`, then `git add --renormalize .` (the new `.gitattributes` forces LF), `git status` (the stale "added and deleted" entries go away) and check the author identity of the commit (a noreply address if the work address must not become public).
- [ ] **A real install on the k3d with the new Jobs**, and `docker build` of both images with the pinned digests (the Jobs are not hooks any more; Helm's `keep` and no-wait semantics are assumed, not run). Check that `helm upgrade --install --wait --timeout 30m` leaves the release `deployed` when a Job fails (block DNS for it).
- [ ] **Production in the portal** (`infrastructure/TODO.md`): `envs/prod` for pin-map (host, `auth.idp.issuer`, `portal.appsUrl`), sealed secrets, DNS, certificate and the second `/tiles` Ingress behind cert-manager (one Certificate, the annotation only on the main Ingress), a default StorageClass, the production IdP client with a `{bcrypt}` secret, `apps.json`, and who runs `helm upgrade --install`.
- [ ] **Freeze `V001`** at the first production deploy: from then on migrations are append-only, and `helm rollback` does not roll the schema back.
- [ ] **The database locale** (C locale, see Data below) must be decided before the first production database is created.
- [ ] Memory: measured on 2026-12-04 on the local k3d at light load (image 139 MB, RSS 259 MB with anon 229 MB, working set 239 Mi, limit 352 Mi); accepted by the owner, no further optimisation. Re-read on the real node after the first deploy (`kubectl -n pinmap top pod`), including the worst case of an account export.
- [x] (done 2026-12-04: `skills` and `pinmap` use the shared libraries, `rwx` was hardened separately and is wired after its Spring Boot 4.2 upgrade) **Bring the security hardening of pin-map to `skills` and `rwx`** in one step (the rule: fix all three copies): the full Content-Security-Policy, `Referrer-Policy: no-referrer`, the whitelist of the logged OAuth error code, the cookie `Max-Age` from the session timeout, the 413 size filter, then update the allow-list of `infrastructure/scripts/check-shared-copies.sh` with `--update` (it exits non-zero now because pin-map is ahead). Each app needs its own CSP origins (`rwx` shows book covers from other hosts).

## Deploy and operations

- [x] **Hook-Job resilience to transient DNS failures** (done, change `release-polish`): the Jobs are ordinary Jobs (not hooks) with retries and timeouts around every download (`deploy/tools/net.sh`, values `tools.network`), `backoffLimit`, `activeDeadlineSeconds` and a time to live; the release cannot be left `failed` by a download. Script tests with a fake network run in CI. Still to do: the block-DNS test on a real cluster (above).
- [ ] Jobs, small items left: the short window in which `map-assets.sh` swaps its directory (a request in that moment gets 404 for a glyph), a `startupProbe` for the tiles nginx, SPDX headers in source files (not required by the AGPL).
- [ ] **Rate limiting at the proxy** for the public endpoints (`/api/v1/geo/**`, `/api/v1/shared/*`, `/oauth2/authorization/*`, the city index export): the application only bounds the work per request (limits, timeouts, a size cap). The anonymous pre-login sessions (`/oauth2/authorization/idp`, 10 minutes) can fill `SPRING_SESSION` without a limit.
- [ ] **Forwarded headers.** `server.forward-headers-strategy=framework` trusts `X-Forwarded-*` from whoever reaches port 8080; the share link URL and the OIDC `redirect_uri` are built from them. Observed on the local k3d: a request sent through Traefik with `X-Forwarded-Proto: https` reached the app as `http` (Traefik overwrote it), while the same header sent straight to the pod made the cookies `Secure; SameSite=Lax`. Confirm on the production k3s that Traefik is not configured with `trustedIPs` or `insecure`, and that the NetworkPolicy lets only the ingress controller reach 8080 (the chart does).
- [ ] **Account export is built in memory.** The limits bound it (200 projects x 500 pins x 1500 connections is the worst case, not measured at `-Xmx96m`); stream it if the limits are raised or the real node shows pressure. The same for the **pagination** of the project list and of `GET /projects/{id}`: not needed while the limits hold, add it before raising them.
- [ ] **Share token stays in clear text** (accepted risk, ADR-0005): revisit if the link is ever shown once only.

## Frontend

- [ ] **Browser smoke check in CI.** `frontend/e2e` (Playwright in a container, an in-memory API mock, real tiles; 87 checks, stable over repeated runs) covers the signed-in screens and would have caught the two bugs that jsdom could not see (the missing MapLibre worker file, the 0 px high map container). Left: run a small part of it in CI against the built image (`/map` loads, the canvas is not empty, no request failed) and keep the rest as a local tool.
- [x] Split the JS bundle: the map is loaded lazily (entry chunk 344 KB, 104 KB gzip; the map chunk 1146 KB plus its 520 KB worker only on screens with a map).
- [ ] **Keyboard and screen-reader path to connect and delete pins** (known gap of the map-only screen; `service-skills` has a `mapNav.ts` that can be the base). "Connect to…" and the keyboard feedback of the UI/UX review reduced it, but a list alternative to the map is missing.
- [ ] Dark map style (the page follows the OS theme, the map is light only).
- [ ] Real devices: long press, drag from the handle, the Add pin form with the keyboard on a phone and the safe areas on a notched iPhone were checked in emulation only (iOS Safari, VoiceOver and TalkBack are not verified).
- [ ] Small: relative dates in the project list ("edited 2d ago"), the badge in the collapsed side navigation (it shows a dot only), the place names of the map follow the interface language only where the tiles carry them.

## Product decisions

- [ ] One map with all projects at once (the reason for per-project colours).
- [ ] More than one connection between the same two pins (a return by another mode): one thread per pair for now.
- [ ] Offline-first and the PWA (`docs/ROADMAP.md`, phase 2).

## Data

- [ ] The portal's databases use the C locale (`lower()` leaves non-ASCII capitals). The GeoNames loader lower-cases with the ICU collation; any other server-side case-insensitive search over non-ASCII text needs the same (see `infrastructure/TODO.md`, "Database locale"). Primary-name ranking in the city search still uses `lower(name)` and can miss a primary name that starts with a non-ASCII capital.
- [ ] Hand-written distance formula: measure `nearby` and the search on the real data (the plans were reasoned, not taken); PostGIS only if the data or the load grows by orders of magnitude (ADR-0005).

## Shared components

- [x] Step 1 of the extraction is done for pin-map (change `shared-libraries`): the security core, `common`, the platform defaults and the test kit are the libraries `com.javanix.portal:identity`, `-web` and `-testkit` 0.1.1; widgets 0.3.0 for the UI. Left: step 2 (entities, `AccountService`, controllers, Flyway tables) after the schema is frozen, the reusable CI, and `rwx` (Spring Boot 4.2 first). A fix in shared code is made in `infrastructure/shared`, released and the pin raised here.
