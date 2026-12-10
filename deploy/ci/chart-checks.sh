#!/bin/sh
# Pin-map-specific chart checks: the values schema must hold the app's contract, and the pieces specific to this
# chart (tiles nginx, PVC, /tiles Ingress, ops Jobs) must be there and must not use env vars for secrets. Generic checks
# (lint, kubeconform, forbidden kinds) are the portal's reusable workflow, or ../internal-ci/scripts/ci/chart-static.sh locally.
# Usage: deploy/ci/chart-checks.sh [chart dir] [values file]
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)
chart=${1:-$root/deploy/chart}
values=${2:-$chart/ci/values-ci.yaml}

# the CI values themselves must render, or every rejection below would pass for the wrong reason
rendered=$(helm template pinmap "$chart" -f "$values")

# expect_reject <label> <helm --set argument>
expect_reject() {
  if helm template pinmap "$chart" -f "$values" --set "$2" >/dev/null 2>&1; then
    echo "values schema accepted $1" >&2
    exit 1
  fi
  echo "rejected as expected: $1"
}

expect_reject "replicaCount=2" replicaCount=2
expect_reject "an empty ingress.host" ingress.host=
expect_reject "an empty database.host" database.host=
expect_reject "an empty database.existingSecret" database.existingSecret=
expect_reject "an empty auth.idp.issuer" auth.idp.issuer=
expect_reject "an empty auth.idp.clientId" auth.idp.clientId=
expect_reject "an empty auth.idp.existingSecret" auth.idp.existingSecret=
expect_reject "an issuer with a trailing slash" auth.idp.issuer=https://idp.example.com/
expect_reject "an internalUrl with a trailing slash" auth.idp.internalUrl=http://idp.example.com/
expect_reject "a tiles size without a unit" tiles.persistence.size=2
expect_reject "a malformed tiles bbox" tiles.load.bbox=abc
expect_reject "a negative GeoNames population" geonames.minPopulation=-1
expect_reject "an unknown top-level key (a typo)" bogus=1
expect_reject "an unknown key under tiles.load (a typo)" tiles.load.bogus=1
expect_reject "an unknown key under geonames (a typo)" geonames.bogus=1
expect_reject "a Job deadline of a few seconds" tiles.load.activeDeadlineSeconds=10
expect_reject "zero download tries" tools.network.retries=0

# expect_present <label> <extended regex over the rendered manifests>
expect_present() {
  if ! printf '%s\n' "$rendered" | grep -qE "$2"; then
    echo "missing in the rendered chart: $1" >&2
    exit 1
  fi
  echo "present as expected: $1"
}

expect_present "the tiles PVC" '^  name: pinmap-tiles$'
expect_present "the /tiles Ingress path" '^ +- path: /tiles$'
expect_present "the app Ingress path /" '^ +- path: /$'
expect_present "the GeoNames CronJob" '^kind: CronJob$'
expect_present "the tiles nginx image pinned by digest" 'image: "[^"]+:[^"@]+@sha256:[0-9a-f]{64}"'
expect_present "the glyph and sprite commit pinned (40 hex digits, not a branch)" 'name: ASSETS_REF, value: "[0-9a-f]{40}"'
expect_present "a deadline on the Jobs" 'activeDeadlineSeconds: [0-9]+'
expect_present "a database connect timeout for the GeoNames Job" 'name: PGCONNECT_TIMEOUT'
expect_present "download retries and timeouts for the Jobs" 'name: NET_RETRIES'

# nothing rendered for the tiles may carry the label the app Service selects by (app.kubernetes.io/name: pinmap)
if helm template pinmap "$chart" -f "$values" --show-only templates/tiles.yaml | grep -qE 'app.kubernetes.io/name: pinmap$'; then
  echo "the tiles objects carry the app's name label" >&2
  exit 1
fi

# the keys of the shared libraries (com.javanix.portal:identity): the IdP settings are portal.auth.idp.*, the client secret is
# mounted as the file portal.auth.idp.client-secret, and no pinmap.* key of the earlier copies is rendered
printf '%s\n' "$rendered" | grep -q 'path: portal.auth.idp.client-secret' || { echo "the client secret is not mounted as the file portal.auth.idp.client-secret" >&2; exit 1; }
printf '%s\n' "$rendered" | grep -qE 'pinmap\.(auth|portal)|PINMAP_' && { echo "an old pinmap.* key is still rendered" >&2; exit 1; }
echo "present as expected: portal.auth.idp.* keys and the client secret file"

# secrets are files: no env var carries a password or a secret
if printf '%s\n' "$rendered" | grep -qE 'name: [A-Z_]*(PASSWORD|SECRET|TOKEN)'; then
  echo "an env var named like a secret was rendered" >&2
  exit 1
fi

# The Jobs are ordinary Jobs, never Helm hooks: a hook is waited for by helm install and upgrade, and a hook that fails or runs
# long would leave the release failed. Each Job is kept out of Helm's cleanup (a running one survives an upgrade) and removed by
# Kubernetes after its time to live.
# job_names <rendered yaml> <name prefix>: the names of the Jobs whose name starts with the prefix
job_names() { printf '%s\n' "$1" | grep -E "^  name: $2-[0-9]+-[a-z0-9]{5}$" || true; }
count() { printf '%s\n' "$1" | grep -c . || true; }

for mode in "" "--is-upgrade" "--set tiles.load.enabled=true --set geonames.load.enabled=true" ; do
  # shellcheck disable=SC2086
  out=$(helm template pinmap "$chart" -f "$values" $mode)
  if printf '%s\n' "$out" | grep -q 'helm.sh/hook'; then
    echo "a Helm hook was rendered (mode: ${mode:-install}); the Jobs must be ordinary Jobs" >&2
    exit 1
  fi
done
echo "present as expected: no Helm hook in any mode"

installed=$(helm template pinmap "$chart" -f "$values")
[ "$(count "$(job_names "$installed" pinmap-tiles-load)")" = 1 ] || { echo "the tiles load Job is not rendered once at install" >&2; exit 1; }
[ "$(count "$(job_names "$installed" pinmap-geonames)")" = 1 ] || { echo "the GeoNames Job is not rendered once at install" >&2; exit 1; }
printf '%s\n' "$installed" | grep -q '/opt/tools/load-map.sh' || { echo "the tiles Job does not run load-map.sh" >&2; exit 1; }
printf '%s\n' "$installed" | grep -q 'MAP_ASSETS_DIR' || { echo "the tiles Job has no MAP_ASSETS_DIR" >&2; exit 1; }
# the Jobs are kept by Helm (resource-policy keep) and have a time to live; one annotation per Job
[ "$(printf '%s\n' "$installed" | grep -c 'helm.sh/resource-policy: keep')" -ge 3 ] || { echo "the Jobs or the tiles PVC lack resource-policy keep" >&2; exit 1; }
printf '%s\n' "$installed" | grep -q 'ttlSecondsAfterFinished: [0-9]' || { echo "the Jobs have no time to live" >&2; exit 1; }
echo "present as expected: one tiles Job and one GeoNames Job at install, kept by Helm, with a time to live"

upgraded=$(helm template pinmap "$chart" -f "$values" --is-upgrade)
if [ -n "$(job_names "$upgraded" pinmap-tiles-load)" ] || [ -n "$(job_names "$upgraded" pinmap-geonames)" ]; then
  echo "a load Job was rendered at an upgrade without the on-demand flags" >&2
  exit 1
fi
printf '%s\n' "$upgraded" | grep -q '^kind: CronJob$' || { echo "the GeoNames CronJob is missing at an upgrade" >&2; exit 1; }
loaded=$(helm template pinmap "$chart" -f "$values" --is-upgrade --set tiles.load.enabled=true --set geonames.load.enabled=true)
[ "$(count "$(job_names "$loaded" pinmap-tiles-load)")" = 1 ] || { echo "tiles.load.enabled=true did not render the tiles Job at an upgrade" >&2; exit 1; }
[ "$(count "$(job_names "$loaded" pinmap-geonames)")" = 1 ] || { echo "geonames.load.enabled=true did not render the GeoNames Job at an upgrade" >&2; exit 1; }
quiet=$(helm template pinmap "$chart" -f "$values" --set tiles.load.onInstall=false --set geonames.load.onInstall=false)
if [ -n "$(job_names "$quiet" pinmap-tiles-load)" ] || [ -n "$(job_names "$quiet" pinmap-geonames)" ]; then
  echo "onInstall=false still rendered a load Job" >&2
  exit 1
fi
echo "present as expected: upgrades render no load Job unless asked; onInstall=false renders none at install"

# the certificate belongs to the main Ingress: the /tiles Ingress must carry no cert-manager annotation (a second
# Certificate for the same secret), yet it keeps the other annotations and the tls block
tls="--set ingress.tls.enabled=true --set ingress.tls.clusterIssuer=letsencrypt --set-string ingress.annotations.example\\.com/keep=yes --set-string ingress.annotations.cert-manager\\.io/issuer=other"
# shellcheck disable=SC2086
main_ingress=$(helm template pinmap "$chart" -f "$values" $tls --show-only templates/workload.yaml)
# shellcheck disable=SC2086
tiles_ingress=$(helm template pinmap "$chart" -f "$values" $tls --show-only templates/tiles.yaml)
printf '%s\n' "$main_ingress" | grep -q 'cert-manager.io/cluster-issuer: letsencrypt' || { echo "the main Ingress lost the cert-manager issuer annotation" >&2; exit 1; }
if printf '%s\n' "$tiles_ingress" | grep -q 'cert-manager.io'; then
  echo "the /tiles Ingress carries a cert-manager annotation" >&2
  exit 1
fi
printf '%s\n' "$tiles_ingress" | grep -q 'example.com/keep: ' || { echo "the /tiles Ingress dropped an ordinary annotation" >&2; exit 1; }
printf '%s\n' "$tiles_ingress" | grep -q 'secretName: pinmap-tls' || { echo "the /tiles Ingress lost the tls block" >&2; exit 1; }
echo "present as expected: the cert-manager issuer annotation is on the main Ingress only"

# base images are pinned by digest
for dockerfile in "$root/deploy/Dockerfile" "$root/deploy/tools/Dockerfile"; do
  if grep -E '^FROM ' "$dockerfile" | grep -vqE '@sha256:[0-9a-f]{64}'; then
    echo "$dockerfile has a base image that is not pinned by digest" >&2
    exit 1
  fi
done
echo "present as expected: every base image is pinned by digest"
# nothing of the map is in the application image
if grep -nE 'public/map|map-assets' "$root/deploy/Dockerfile" >/dev/null; then
  echo "deploy/Dockerfile refers to map files" >&2
  exit 1
fi
echo "chart checks passed"
