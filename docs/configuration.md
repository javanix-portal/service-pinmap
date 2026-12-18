# Configuration

Non-secret settings are chart values rendered into a ConfigMap as Spring configuration; secrets are mounted files named after the Spring property and imported with `configtree:`. Local runs use the portal's k3d and `bootRun`. See `docs/infra-contract.md`. The keys `portal.*` belong to the shared libraries `com.javanix.portal:identity` and `com.javanix.portal:web` (see [shared-java-libs integration](https://github.com/javanix-portal/shared-java-libs/blob/main/docs/wiring-an-app.md)); the keys `pinmap.*` are the app's own.

| Property | Where | Description |
|---|---|---|
| `spring.datasource.url` | chart values `database.host`, `port`, `name` | JDBC URL of the database `pinmap` on the portal PostgreSQL |
| `spring.datasource.username` / `password` | secret `pinmap-db` (files) | credentials of the role `pinmap` |
| `portal.auth.idp.issuer` | `auth.idp.issuer` | public issuer of the portal IdP, no trailing slash (key of `com.javanix.portal:identity`; env `PORTAL_AUTH_IDP_ISSUER`) |
| `portal.auth.idp.internal-url` | `auth.idp.internalUrl` | optional base for server-side IdP calls |
| `portal.auth.idp.client-id` | `auth.idp.clientId` | `pinmap` |
| `portal.auth.idp.client-secret` | secret `pinmap-oidc` (file named `portal.auth.idp.client-secret`) | OIDC client secret |
| `pinmap.sample-data.enabled` | env `PINMAP_SAMPLE_DATA_ENABLED`, default `true` | every new account gets a sample project "Spain trip" (six pins, five connections) in the sign-up transaction; read at run time; the test profile sets it to `false` |
| `portal.apps-url` | `portal.appsUrl` | public `apps.json` of the portal; empty means no app switcher; its origin is also allowed in `img-src` and `connect-src` of the Content-Security-Policy |
| `portal.security.public-get` | `application.yaml` | what anyone may GET without a session: `/api/v1/info`, `/api/v1/geo/**`, `/api/v1/shared/*` |
| `portal.security.csp.<directive>` | `application.yaml` | what pin-map adds to the Content-Security-Policy of the library: `img-src` `blob:`, `worker-src` and `child-src` `'self', blob:` (MapLibre) |
| `management.server.port` | chart `extraPorts` | 8081, container-only |
| `pinmap.limits.max-projects` / `max-pins` / `max-connections` | defaults `200` / `500` / `1500` | per user, per project, per project; beyond them 422 `limit_reached` (a clone counts as a project; a repeated create does not count) |
| `portal.limits.max-body-bytes` | default `1048576` | largest request body; beyond it 413 `payload_too_large` (checked ahead of the security chain; key of `com.javanix.portal:web`) |
| `spring.session.timeout` | default `30d` | session timeout; the `SESSION` cookie `Max-Age` is the same (written once, at sign-in) |

## Chart values of the ops Jobs and the tiles (`deploy/chart/values.yaml`)

Tiles, glyphs, sprites and GeoNames are loaded by ordinary Jobs of the chart, not by the app and not by Helm hooks (`deploy/chart/README.md` has the commands). The values that matter:

| Value | Default | Meaning |
|---|---|---|
| `tiles.persistence.size` / `storageClass` | `2Gi` / cluster default | the PVC `pinmap-tiles` (the world archive is about 560 MB) |
| `tiles.load.onInstall` / `enabled` | `true` / `false` | run the tiles Job once at install / run it again on demand (`helm upgrade --reuse-values --set tiles.load.enabled=true`) |
| `tiles.load.maxZoom`, `bbox`, `build`, `force` | `8`, whole world, `latest`, `false` | what is extracted from the Protomaps build |
| `tiles.load.assetsRef` | a commit id | `protomaps/basemaps-assets` commit for the glyphs and sprites (never a branch) |
| `tiles.load.backoffLimit` / `activeDeadlineSeconds` | `2` / `7200` | Job retries and total time |
| `geonames.load.onInstall` / `enabled` | `true` / `false` | the GeoNames Job once at install / on demand (`geonames.load.enabled=true`) |
| `geonames.minPopulation` | `1000` | smallest city to load (500, 1000, 5000 or 15000) |
| `geonames.schedule` | `0 3 * * 0` | weekly CronJob; empty disables it |
| `geonames.waitSeconds`, `connectTimeoutSeconds` | `900`, `10` | wait for the tables the app creates; database connect timeout (`PGCONNECT_TIMEOUT`) |
| `geonames.backoffLimit` / `activeDeadlineSeconds` / `force` | `3` / `3600` / `false` | Job retries, total time, load even when unchanged |
| `jobs.ttlSecondsAfterFinished` | `259200` | Kubernetes removes finished Jobs (failed ones too) after 3 days |
| `tools.network.retries`, `retryDelaySeconds`, `connectTimeoutSeconds`, `maxTimeSeconds` | `5`, `10`, `15`, `900` | tries, first pause (doubled, at most 120 s), connect and per-download timeouts of every download |
| `tools.image.repository` / `tag` | `ghcr.io/davydov-vyacheslav/pinmap-tools` / chart `appVersion` | the ops image of `deploy/tools` |

Everything unknown is rejected by `values.schema.json` (a typo in a key is an error).

## Bounds that keep the pod inside its memory (JVM `-Xmx96m`, limit 352 Mi)

- Tomcat 20 threads, Hikari 4 connections, request body at most 1 MB, a project at most 500 pins and 1500 connections, an account at most 200 projects: the largest answers (`GET /projects/{id}`, `GET /me/export`) are bounded by these numbers, and the export is read in three queries, not three per project. The worst case of an account export (200 full projects) is not measured; lower the limits if the real node shows pressure.
- The city index (`GET /api/v1/geo/cities/export`) is built once per dataset version into a temporary file (about 5 MB for 170 thousand cities) and served from it; the 64 Mi `/tmp` of the pod is its only storage. The test `CityIndexScaleTest` (task `scaleTest`) builds it in a 128 MB heap.
- Public geo queries stop after 3 s (503 `timeout`); a search needs two characters after trimming, and two characters match the beginning of the primary name only.
