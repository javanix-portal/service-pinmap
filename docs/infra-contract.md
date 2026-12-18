# Pinmap platform parameters

Inherits [application/platform contract v1](https://github.com/javanix-portal/infrastructure/blob/main/docs/contracts/application-platform-v1.md)
and [shared platform requirements](https://github.com/javanix-portal/infrastructure/blob/main/docs/contracts/application-platform-v1.md#verification).
This file supplies service-specific parameters and exceptions. Common ownership, database, OIDC, secret,
ingress and telemetry rules are defined once in infrastructure. Historical contract versions remain in Git history.
The executable names and pins are in deploy/chart/values.yaml, Chart.yaml/Chart.lock and deploy/local/values-local.yaml.
Platform readiness: [infrastructure README](https://github.com/javanix-portal/infrastructure) and its TODO;
service verification/open work remains in this repository's TODO/ROADMAP and OpenSpec changes.

| Parameter | Value |
|---|---|
| Chart, release, namespace, database, role, OIDC client | `pinmap` |
| Database Secret | `pinmap-db` (`username`, `password`) |
| OIDC Secret | `pinmap-oidc` (`client-secret`) |
| Platform database credential Secret | `pg-pinmap` in `persistence` |
| k3d origin | `http://pinmap.localhost:9000` |
| Host bootRun origin | `http://pinmap.localhost:8080` |

Register each origin with `/api/v1/auth/oidc/callback` and its root as the post-logout redirect.
Register the back-channel logout/account-erasure URI in service-idp for this client.

- **Tiles, glyphs and sprites**: a PVC `pinmap-tiles` (size a value, default 2Gi, storage class a value, kept on `helm uninstall`) served read-only by a small nginx at the path `/tiles` of the app's Ingress host (`/tiles/world.pmtiles`, `/tiles/map/fonts/...`, `/tiles/map/sprites/v4/...`). The Ingress must pass `Range` and not compress `.pmtiles`. Java is not in the data path.
- **Ops Jobs in the namespace**: ordinary Jobs (not Helm hooks) for the tiles and the glyphs and sprites, and for GeoNames, once at install and on demand, plus a weekly GeoNames CronJob. A failing download never fails the release. Egress needed by the Jobs: `build-metadata.protomaps.dev`, `build.protomaps.com`, `codeload.github.com` (glyphs and sprites, pinned commit), `download.geonames.org`, and the database through the `portal.dev/db-access` label; the kubelet pulls the images from `ghcr.io` (tools image) and Docker Hub (`registry-1.docker.io`, `auth.docker.io`, `production.cloudflare.docker.com`, tiles nginx). The NetworkPolicy of the app does not restrict egress. Details and rerun commands: `deploy/chart/README.md`.
- **Public endpoints**: `/api/v1/geo/**` (with a statement timeout; no rate limit yet, to be set at the Ingress), `GET /api/v1/shared/{token}`, `/api/v1/info`; anonymous reads create no session.
- **Bounds**: at most 200 projects per user, 500 pins and 1500 connections per project, request bodies up to 1 MB (`pinmap.limits.*` and `portal.limits.max-body-bytes`, 422 `limit_reached` and 413 `payload_too_large`). The Ingress should not allow larger bodies either.
- **Pod**: one replica, `Recreate`, uid 10001, read-only root, management port 8081 container-only with only the probe groups and `prometheus`. Resources (accepted by the owner on 2026-12-04, measured on the local k3d at light load; to be read again on the real node after the first deploy): request 288Mi, limit 352Mi; image 139 MB, RSS 259 MB, working set 239 Mi. The tiles nginx: 16Mi request, 64Mi limit.
- **Database access**: Hikari pool 4, Flyway at startup with the same role, `V001` edited in place until the first deploy and append-only afterwards; `helm rollback` does not roll the schema back.
- **Install**: `helm upgrade --install --wait --timeout 30m`, never `--wait-for-jobs`.

- Database extension `pg_trgm`, C locale; no PostGIS. App limits remain `pinmap.*`, shared limits/security remain `portal.*`.
- CSP adds blob images/workers and MapLibre child sources through portal.security properties; anonymous geo/share reads create no session.
- Production host/TLS/sealed secrets, ingress rate limits and public package access still need explicit verification.
