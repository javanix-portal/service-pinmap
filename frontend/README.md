# Pin-map frontend

React, Vite and TypeScript, with the portal shell `@javanix-portal/widgets`, Tailwind, TanStack Query and MapLibre GL with PMTiles. Spec: `docs/openspec/specs/web/spec.md` and the current changes in docs/openspec/changes. The built files go into the Spring jar (one image, see `deploy/Dockerfile`).

Setup/check commands: [contributing](../CONTRIBUTING.md). Node is pinned by .node-version.
API types are generated from ../api/openapi.yaml; do not edit src/api/schema.d.ts.

## Map data is not in this repository

Tiles, fonts and sprites are map data. None of them is in the sources or in the image: `world.pmtiles`, `map/fonts/` and `map/sprites/` live on the PVC of the tiles nginx and are loaded by the chart Jobs (`deploy/tools`, ADR-0012). The style (`src/features/map/mapStyle.ts`) reads them from the app's own origin:

| What         | URL                                        |
| ------------ | ------------------------------------------ |
| tile archive | `/tiles/world.pmtiles`                     |
| glyphs       | `/tiles/map/fonts/{fontstack}/{range}.pbf` |
| sprite       | `/tiles/map/sprites/v4/light`              |

**In development** the Vite server proxies `/tiles` to the portal's k3d Ingress (`http://pinmap.localhost:9000`, override with `PINMAP_TILES_PROXY`). Why: the same URLs and the same data as in production, nothing to keep in sync, and no 13 MB of fonts and sprites in git or in a local folder that could end up in the image. It needs the portal's local environment (`infrastructure/scripts/local/up.sh`) with the pinmap chart installed and its tiles Job finished; without it the map shows no base layer, and the rest of the app still works.

## Browser harness

`e2e/` drives the real UI in headless Chromium against an in-memory mock of the API (`e2e/README.md`): `NODE_AUTH_TOKEN=... bash e2e/run.sh`. It is the check for what jsdom cannot see (the map, layout at phone width, touch targets, the credits, the lazy map chunk).

## Code splitting

The map (MapLibre, about 1.1 MB, and its 520 KB worker) is loaded only by the screens that show a map (`ProjectPage`, `SharedPage`, the anonymous map), through `React.lazy`; the sign-in, the projects list and Settings load the main chunk only.
