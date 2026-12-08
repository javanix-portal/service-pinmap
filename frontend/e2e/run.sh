#!/usr/bin/env bash
# Builds the bundle with the test hook (VITE_E2E) and runs the browser scenarios against the in-memory mock API.
# Needs Docker, a running portal k3d (for the tiles and the city search), and NODE_AUTH_TOKEN in the environment
# (for `npm ci`; for example NODE_AUTH_TOKEN=$(security find-generic-password -a "$USER" -s npm-github-read -w)).
# Usage: [SKIP_BUILD=1] frontend/e2e/run.sh [scenario ...]   (SKIP_BUILD reuses dist-e2e)    Screenshots: frontend/e2e/out/
set -euo pipefail
cd "$(dirname "$0")/../.."          # repository root
: "${NODE_AUTH_TOKEN:=}"
[ -n "${SKIP_BUILD:-}" ] || : "${NODE_AUTH_TOKEN:?set NODE_AUTH_TOKEN (read:packages) for npm ci}"
[ -n "${SKIP_BUILD:-}" ] || docker run --rm -e NODE_AUTH_TOKEN -v "$PWD":/repo -v pinmap_fe_node_modules:/repo/frontend/node_modules -w /repo/frontend \
  node:24-alpine sh -c 'npm ci >/dev/null 2>&1 && npm run api:gen >/dev/null && VITE_E2E=1 npx vite build --outDir dist-e2e >/dev/null'
docker run --rm -v "$PWD/frontend":/work -v pinmap_e2e_node_modules_1652:/work/e2e/node_modules -w /work/e2e \
  --add-host=host.docker.internal:host-gateway mcr.microsoft.com/playwright:v1.65.2-noble \
  sh -c 'test -d node_modules/playwright || (npm init -y >/dev/null 2>&1; npm i playwright@1.65.2 --silent >/dev/null 2>&1); cd /work && node e2e/scenarios.mjs "$@"' sh "$@"
