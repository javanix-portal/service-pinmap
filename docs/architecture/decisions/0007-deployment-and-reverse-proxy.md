# ADR-0007: Deployment and the reverse proxy

**Status:** superseded by [ADR-0012](0012-deployment-on-the-portal.md) (2026-12-04). Kept for history.

## Deployment

- Docker Compose in `deploy/compose` (`nginx`, `app`, `postgres`, a tiles volume, a `web` dev server, and one-shot ops containers under the profile `tools`). A Helm chart in `deploy/helm` and images on Docker Hub come later (see the [roadmap](../../ROADMAP.md)). The application container exposes its port and a JDWP debug port directly for development.
- Ops tools run as containers (`protomaps/go-pmtiles` for tiles, a `postgres` image for `psql` plus `curl` for GeoNames), so the host needs nothing but Docker.
- Observability baseline from the start: Spring Actuator and Micrometer with a Prometheus endpoint.
- ArgoCD and Grafana are phase 2: pick one first.

## Reverse proxy

- A thin reverse proxy is the single entry point: `/api/*` and the SPA go to the app (to the module apps in microservice mode), `/tiles/*` goes straight to object storage. Java is not in the tile data path.
- Tiles are public map data, so the `tiles/` prefix allows anonymous read. Everything else in the bucket stays private. CORS allows only the app origin, `Range` is passed through, and responses are cacheable. If access logs later show abuse, add rate limiting or close access (phase 2+).
- Filesystem mode (the Compose default): the same route serves the tiles volume as static files, read-only. `.pmtiles` files are never compressed by the proxy (the archive is already compressed and clients use `Range`).
- Kubernetes: the proxy is replaced by an ingress with the same routes; the tiles volume becomes a PVC or the S3 mode below, so nothing in the app or the web client changes.
- S3 mode: a plain proxy cannot sign S3 requests, so only public prefixes can be read anonymously. SeaweedFS must be configured to allow anonymous reads for that prefix only (verify when setting it up).
- Permissioned static data later: the proxy asks the app whether a request is allowed (forward auth: nginx `auth_request` or Caddy `forward_auth`) and then streams the bytes itself, or the app issues short-lived presigned URLs. In both cases Java decides and the proxy moves the bytes. A private S3 prefix behind the proxy needs request signing (proxy module, Envoy, or the SeaweedFS filer HTTP interface) or presigned URLs. Decide when the first private data appears.
- Access to tiles is logged at the proxy. Analysis is phase 2+ (see the [roadmap](../../ROADMAP.md)).
