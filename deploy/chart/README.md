# Helm chart `pinmap`

The app (Spring Boot with the frontend inside), the tiles nginx with its PVC, and the ops Jobs, on the portal's
`portal-lib`. The contract with the platform is `docs/infra-contract.md`; the decisions are ADR-0012.

## Install and upgrade

```
helm upgrade --install pinmap deploy/chart -n pinmap -f <your values> --wait --timeout 30m
```

- `--wait` waits for the Deployments (the app and the tiles nginx) to be ready. Their readiness does not depend on the Jobs:
  the tiles nginx answers `/healthz` with an empty volume, the app starts without cities and tiles.
- Do **not** add `--wait-for-jobs`. The Jobs below download hundreds of megabytes; waiting for them would tie the release
  to the speed and luck of the network.
- `--timeout 30m` is for a slow image pull of the first install (the app image is about 140 MB). Nothing else in the release
  takes long.

## The Jobs

There are two kinds of work, and none of it is a Helm hook (a hook is waited for by Helm, and a hook that fails or runs
long leaves the release `failed`). They are ordinary Jobs with a name unique per render
(`pinmap-tiles-load-<revision>-<suffix>`, `pinmap-geonames-<revision>-<suffix>`), kept out of Helm's cleanup
(`helm.sh/resource-policy: keep`, so an upgrade never kills a running one) and removed by Kubernetes
`jobs.ttlSecondsAfterFinished` (3 days) after they finish, failed ones too.

| Work | When | Values |
|---|---|---|
| Tiles: the PMTiles archive, then glyphs and sprites, onto the tiles PVC (`load-map.sh`) | once at install; on demand | `tiles.load.onInstall`, `tiles.load.enabled` |
| GeoNames into the table `cities` (`geonames.sh`; waits, up to `geonames.waitSeconds`, for the tables the app creates) | once at install; on demand; weekly by the CronJob | `geonames.load.onInstall`, `geonames.load.enabled`, `geonames.schedule` |

Every download is retried with a growing pause and has a connect and a total timeout (`tools.network`), the Jobs have
`backoffLimit` and `activeDeadlineSeconds`, and the scripts do nothing when their data is already up to date (a stamp of the
build and settings, the GeoNames dataset version).

### Look at them

```
kubectl -n pinmap get jobs,cronjobs
kubectl -n pinmap logs job/<name>
```

### Run them again

A first install whose Job failed (the network was down, the disk was full) is repaired by running the Job again; the release
itself is fine.

```
# tiles, glyphs and sprites, a new Job
helm upgrade pinmap deploy/chart -n pinmap -f <your values> --reuse-values --set tiles.load.enabled=true
# GeoNames, a new Job (or the CronJob's template, without Helm)
helm upgrade pinmap deploy/chart -n pinmap -f <your values> --reuse-values --set geonames.load.enabled=true
kubectl -n pinmap create job --from=cronjob/pinmap-geonames pinmap-geonames-now
```

Run `helm upgrade` again without the flag afterwards (or leave it: with the flag set every upgrade starts another Job; the
scripts do nothing when the data is current, but they do download first). `tiles.load.force=true` and `geonames.force=true`
load even when nothing changed.

## What the Jobs need from the network (egress)

| Host | For |
|---|---|
| `build-metadata.protomaps.dev` | which Protomaps build is the latest (`TILES_BUILD=latest`) |
| `build.protomaps.com` | the PMTiles archive (byte ranges) |
| `codeload.github.com` | glyphs and sprites (`protomaps/basemaps-assets`, pinned by commit) |
| `download.geonames.org` | GeoNames files |
| the database | the namespace carries `portal.dev/db-access=true` |

The kubelet pulls the tools image from `ghcr.io` and the nginx image from Docker Hub (`registry-1.docker.io`,
`auth.docker.io`, `production.cloudflare.docker.com`). Nothing of this is needed by the running app.

## Images

The base images and the tiles nginx are pinned by digest (the tag in front is for people; Dependabot proposes the updates).
`tiles.load.assetsRef` is a commit, not a branch. For the local k3d the values use the plain nginx tag, because an image loaded
with `k3d image import` has no registry digest.

## Uninstall

`helm uninstall` removes the app, the tiles nginx and the CronJob. It keeps the PVC `pinmap-tiles` (an expensive download:
`helm.sh/resource-policy: keep`), the Jobs that are still within their time to live, the database and the Secrets. A new install
adopts the PVC and the tiles script skips the download when the stamp matches. To delete the data too:
`kubectl -n pinmap delete pvc pinmap-tiles`.

## Rollback

`helm rollback` restores the previous app image and values, **not** the database schema (Flyway migrations only go forward;
`V001` is edited in place only until the first real deploy, after that they are append-only).

## Checks

`../internal-ci/scripts/ci/chart-static.sh` (lint, render, kubeconform, forbidden kinds, `deploy/ci/chart-checks.sh`; the same checks CI runs through the reusable workflow, with `'StatefulSet|Secret'` as the forbidden kinds, see `CONTRIBUTING.md`) and
`deploy/ci/tools-tests.sh` (the scripts of `deploy/tools` against a fake network).
