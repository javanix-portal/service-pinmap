# Open Pinmap work

Reviewed against the current source, chart and workflows. Completed first-push/first-release preparation has been removed;
local tags already extend beyond the initial release. This review does not certify remote CI, package access or a live deployment.
Open change checklists stay in `openspec/changes/`; product sequencing stays in [ROADMAP](ROADMAP.md).

## Deployment verification

- [ ] Verify the current GitHub checks and access to `pinmap`, `pinmap-tools`, `charts/pinmap` and the widgets package.
  Desired repository settings are managed by internal-ci; do not recreate the old initial-publication procedure.
- [ ] Rehearse the current image/tools images and non-hook import Jobs on k3d, including a failed download/DNS lookup.
  Record actual Helm `--wait` behaviour and recovery using [deployment operations](../deploy/chart/README.md).
- [ ] On production, verify the existing main and `/tiles` ingresses, TLS, IdP client and forwarded headers.
  Confirm ingress-only access to the application port and spoofed-header handling. Environment/Secret/storage provisioning belongs to
  [infrastructure](https://github.com/javanix-portal/infrastructure/blob/main/TODO.md).
- [ ] Measure memory on the target node during import and a maximally populated account export. Export is built in memory;
  stream it if measured pressure requires it. Review pagination before increasing the configured project/pin/connection limits.

## Confirmed code gaps

- [ ] **Asset directory swap:** `deploy/tools/map-assets.sh` moves the old directory away before moving the new one into place.
  Remove or explicitly handle the serving gap so requests during refresh do not receive transient missing assets.
- [ ] **City ranking and locale:** `CityRepository` still ranks primary names with `lower(c.name)`, while the loader uses ICU.
  Make non-ASCII case handling consistent and cover a capitalized non-ASCII primary name. The database-wide locale decision belongs to infrastructure.
- [ ] **Browser smoke in CI:** wire a small built-image map/worker/tiles check into CI using the existing `frontend/e2e` tooling;
  keep the larger browser suite available locally. Current JS/unit/image checks do not replace this path.
- [ ] **Map accessibility:** provide and test a keyboard/screen-reader path for selecting, connecting and deleting pins,
  including a usable alternative to map-only interaction. Existing “Connect to…” controls do not establish full coverage.

## Runtime and device checks

- [ ] Define and exercise proxy rate limits for public geo/share/export endpoints and pre-login session creation;
  application request-size/time/result bounds do not bound request frequency. Platform configuration belongs to infrastructure.
- [ ] Measure city search and nearby queries on the real dataset, including query plans. Keep the current distance approach
  unless measurements justify changing it; see ADR-0005.
- [ ] Check iOS Safari/installed mode, VoiceOver and TalkBack: long press, drag handle, keyboard in Add pin and safe areas.
  Emulation does not close these checks.

## Deferred product work

Dark map styling, relative project dates, navigation badges, localized map labels, an all-project map, parallel connections
and offline/PWA work remain product choices under [ROADMAP](ROADMAP.md), not deployment blockers.
A tiles startup probe is only needed if actual startup behaviour requires more than the existing readiness/liveness probes.
The clear-text share-token choice remains an accepted ADR-0005 decision; revisit if the display/rotation model changes.
