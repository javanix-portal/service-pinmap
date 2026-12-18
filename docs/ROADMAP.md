# Roadmap

Order of work: spec, then code. Decisions here are not re-litigated without reasons.

## Phase 0: design (done)
Specs, ADRs, UI design. The standalone design (own auth, independent builds, Compose) was replaced by the portal design.

## Walking skeleton (done 2026-11-14, standalone)
`geo` module, tile and GeoNames scripts, anonymous map page on own tiles. Its logic moved into phase 1; Compose is gone.

## Phase 1: pin-map on the portal (done 2026-12-04)
Four changes, archived in `docs/openspec/changes/archive/`:
- `portal-integration`: one modular monolith (`backend/`), OIDC through the portal IdP, JPA, one database on the portal's PostgreSQL, widgets shell, i18n en/ru/uk, Helm chart on `portal-lib`, image, tiles nginx with a PVC, chart Jobs for tiles and GeoNames, portal changes in `infrastructure`.
- `map-ux`: the map as the interface (flags, one thread colour per project, context menus, connect by dragging), project colour, projects in the side navigation, export and deletion of the account, sample project.
- `pin-graph`: pins and connections as a graph (no parent, any number of connections, loops, delete rules), a label for a spot without a city.
- `release-polish`: fixes after the backend, architecture and UI/UX reviews (limits, bounded export and search, race-safe creates, CSP, resilient Jobs, supply chain, repository hygiene, UI polish, the Shared badge).

## First deploy (next)
Use the current [deployment verification checklist](TODO.md#deployment-verification): check current CI/package access, rehearse the import Jobs and recovery on k3d, verify production ingress/IdP/storage settings and measure memory on the target node. Initial publication is complete; production migration changes follow the shared lifecycle rules.

## Phase 2: offline-first PWA
IndexedDB cache and outbox, service worker, installable app, offline city index and tile cache, sync status. The server side is ready (client UUIDs, idempotent `PUT` and `DELETE`, last write wins, the city index export with ETag).

## Later
- One map with all projects at once, more than one connection between two pins, a keyboard path for the map, a dark map style.
- Account linking, UI mockups in Figma or Penpot, rate limits at the Ingress, tile protection if logs call for it.
- PostGIS if the data or the query load grows by orders of magnitude (ADR-0005).
- Photos, text reviews and accommodation on pins.
- Production: DNS, certificates, sealed secrets, observability (the portal's items).
