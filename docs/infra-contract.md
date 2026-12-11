# App and platform contract

What Pin-map (this repository, chart `deploy/chart`) needs from the portal and what it offers. The portal is the owner's `infrastructure` repository: k3s on one OVH VPS, Sealed Secrets, one CloudNativePG cluster, the OIDC IdP and the `portal-lib` chart. Modelled on the contract of `service-skills` (`docs/infra-contract.md` there; read it for the details this file does not repeat). Version 1: written 2026-12-04 for the change `portal-integration` and brought up to date by `release-polish`. It states what pin-map needs; the items marked "open" are not provided by the portal yet (production values, DNS, certificate, sealed secrets; the local k3d has everything else).

Names: application, chart and Helm release `pinmap`, namespace `pinmap`, image `ghcr.io/davydov-vyacheslav/pinmap`, tools image `ghcr.io/davydov-vyacheslav/pinmap-tools`, OCI chart `ghcr.io/davydov-vyacheslav/charts/pinmap`, database and role `pinmap`, IdP client id `pinmap`.

## 1. Who owns what

| Concern | Pin-map | Portal |
|---|---|---|
| Namespace `pinmap` | uses it | creates it with `portal.dev/db-access=true` and `portal.dev/idp-client=true` (local: `up.sh`; production: open) |
| Database `pinmap` | consumes it, the app's Flyway migrates it | entry `{name: pinmap, passwordSecret: pg-pinmap}` in the `postgres` chart (local done); plain PostgreSQL 17 image, `pg_trgm` is the only extension; the database uses the C locale (see `infrastructure/TODO.md`, "Database locale") |
| Identity | OIDC client, no passwords | IdP client `pinmap`, secret under the key `pinmap` of `auth-server-clients` (local done; production: open, with `{bcrypt}`) |
| Secrets | references `pinmap-db` (keys `username`, `password`) and `pinmap-oidc` (`client-secret`) by name | creates them (Sealed Secrets in production, `up.sh` locally) |
| Ingress, TLS | an Ingress from values, plus a second Ingress for `/tiles` on the same host | controller, DNS, cert-manager, HTTP to HTTPS redirect, overwriting client `X-Forwarded-*` (Traefik on the local k3d was seen to overwrite a client `X-Forwarded-Proto`; to be confirmed on the production controller) |
| Observability | emits (management port 8081, `application=pinmap`, JSON logs) | collects (Alloy finds the pod by its port named `management`; the portal's dashboards list `pinmap`) |
| App switcher | reads `apps.json` | hosts it, with an entry `pinmap` (local done) |
| Image and chart | published to GHCR by CI, one version number, packages made public | pulls them |
| Storage | a PVC `pinmap-tiles` | a default StorageClass (or `tiles.persistence.storageClass`) |

## 2. Specifics of pin-map

- **Tiles, glyphs and sprites**: a PVC `pinmap-tiles` (size a value, default 2Gi, storage class a value, kept on `helm uninstall`) served read-only by a small nginx at the path `/tiles` of the app's Ingress host (`/tiles/world.pmtiles`, `/tiles/map/fonts/...`, `/tiles/map/sprites/v4/...`). The Ingress must pass `Range` and not compress `.pmtiles`. Java is not in the data path.
- **Ops Jobs in the namespace**: ordinary Jobs (not Helm hooks) for the tiles and the glyphs and sprites, and for GeoNames, once at install and on demand, plus a weekly GeoNames CronJob. A failing download never fails the release. Egress needed by the Jobs: `build-metadata.protomaps.dev`, `build.protomaps.com`, `codeload.github.com` (glyphs and sprites, pinned commit), `download.geonames.org`, and the database through the `portal.dev/db-access` label; the kubelet pulls the images from `ghcr.io` (tools image) and Docker Hub (`registry-1.docker.io`, `auth.docker.io`, `production.cloudflare.docker.com`, tiles nginx). The NetworkPolicy of the app does not restrict egress. Details and rerun commands: `deploy/chart/README.md`.
- **Public endpoints**: `/api/v1/geo/**` (with a statement timeout; no rate limit yet, to be set at the Ingress), `GET /api/v1/shared/{token}`, `/api/v1/info`; anonymous reads create no session.
- **Bounds**: at most 200 projects per user, 500 pins and 1500 connections per project, request bodies up to 1 MB (`pinmap.limits.*` and `portal.limits.max-body-bytes`, 422 `limit_reached` and 413 `payload_too_large`). The Ingress should not allow larger bodies either.
- **Pod**: one replica, `Recreate`, uid 10001, read-only root, management port 8081 container-only with only the probe groups and `prometheus`. Resources (accepted by the owner on 2026-12-04, measured on the local k3d at light load; to be read again on the real node after the first deploy): request 288Mi, limit 352Mi; image 139 MB, RSS 259 MB, working set 239 Mi. The tiles nginx: 16Mi request, 64Mi limit.
- **Settings keys** (the shared libraries': breaking change of 2026-12-04, change `shared-libraries`): `portal.auth.idp.{issuer,internal-url,client-id}` and `portal.apps-url` rendered by the chart (`portal.appsUrl` is the chart value), the client secret mounted as the file `portal.auth.idp.client-secret` (the secret `pinmap-oidc` is unchanged; `portal-lib.springAppVolumes` takes the prefix `portal`), `portal.limits.max-body-bytes`; environment variables `PORTAL_AUTH_IDP_*`, `PORTAL_APPS_URL`. The keys `pinmap.*` (limits, sample data) are the app's own.
- **Security headers and cookie**: the app sets a Content-Security-Policy (`default-src 'self'`, `worker-src 'self' blob:`, `img-src` (with `blob:`) and `connect-src` with the origin of `portal.apps-url` when set, the GitHub avatar host for images), `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff`; the Ingress must not override them. The session cookie is `Secure` when the request arrives with `X-Forwarded-Proto: https`, `HttpOnly` and `SameSite=Lax`, and lasts 30 days from sign-in.
- **Image**: jlink on alpine with Spring AOT, one image with the frontend inside; base images pinned by digest; tags `X.Y.Z`, `X.Y` (a release only; nothing is pushed from `main`); chart published as an OCI chart with the same version.
- **Database access**: Hikari pool 4, Flyway at startup with the same role, `V001` edited in place until the first deploy and append-only afterwards; `helm rollback` does not roll the schema back.
- **Install**: `helm upgrade --install --wait --timeout 30m`, never `--wait-for-jobs`.

## 3. Open points

- The first CI run on GitHub; making the packages `pinmap`, `pinmap-tools` and `charts/pinmap` public and granting the repository Actions access to the widgets package.
- Production values for pin-map in the portal (`envs/prod`: host, `auth.idp.issuer`, `portal.appsUrl`), sealed secrets, DNS, certificate, the production IdP client, and who runs `helm upgrade --install` (the portal's items, `infrastructure/TODO.md`).
- Rate limits at the Ingress for the public geo endpoints and the share read.
- The shared Java code is a dependency now (`com.javanix.portal:identity`, `-web`, `-testkit`, from `https://javanix-portal.github.io/shared-java-libs/maven`): a build needs network access to that site; step 2 (entities, `AccountService`, the Flyway tables) is tracked in the portal's `TODO.md` ("Shared components").
