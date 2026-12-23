# Changelog

The version of a release is its git tag (`vX.Y.Z`), made when the pull request of the Release button (Actions > release) is merged; write the notes under `## [Unreleased]`; the history before `v0.1.0` is in git.

## [Unreleased]

- **Account lifecycle comes from the shared identity library 0.3.0.** The app keeps only a minimal `users` row (id, timestamps, `disabled_at`) behind `PortalAccountStore`; sign-in, the sign-up event, account deletion, erasure on the IdP's notice, the current user and the shared parts of `DELETE /api/v1/me` and `GET /api/v1/me/export` are the library's. `users.id` is now the UUID the IdP issues as OIDC `sub`, and the `credentials` table is gone from `V001__initial_schema.sql` (edited in place: there is no production deployment yet). Display name and avatar come from the current login session instead of stored data. Signing in again after deleting the account gives the same id with fresh defaults.
- Disabling an account takes effect within 5 seconds (`portal.security.account-cache-ttl`), because an active account is trusted for that long between requests; deleting an account still ends its sessions at once.

## [0.2.6] (2026-12-12)

- Links to the portal's Privacy Policy and Terms of Use on the sign-in page and in Settings; `GET /api/v1/portal` is public.
- "Delete account" deletes the account in the whole portal: after the one confirmation the app posts to `/account/delete` (same origin, CSRF header), which the shared identity library forwards to the identity service; on 200 the identity is already deleted and the browser goes to the returned `redirect` (or `/`). Any other answer means nothing was deleted: the dialog stays open with "Could not delete the account. Nothing was deleted; try again." The dialog says that "Export my data" covers only this app. The app no longer calls `DELETE /api/v1/me` first.
- The app erases an account's data when the identity service reports its deletion (this is now the only way the web flow erases it) (needs the shared libraries with `AccountErasure`).

## [0.2.5] (2026-12-11)

- No changes were recorded for this release.

## [0.2.4] (2026-12-11)

- No changes were recorded for this release.

## [0.2.3]

### Fixed
- The map no longer flickers when the side navigation opens or closes: the resize and the redraw happen synchronously in the same frame (`trackResize` is off, our own observer calls `resize()` and `redraw()`).

### Changed
- **Settings page unified with the other portal apps** (shared grouped components of `@javanix-portal/widgets`, needs the release after 0.3.4, 0.4.0): the Account block is gone (the header profile menu has Sign out from 768 by 480; phones get a Sign out row at the end), the Back link shows only on phones, and there is a Timezone setting next to Language (the backend already stored and validated it; nothing else in the app uses it yet).
- Pin-map's accent colour is green (light `#137636`, dark `#4ade80`), so each portal app has its own: RWX orange, Skill Tree blue. The app icon is `frontend/public/icon.svg` (a tile in the new accent, also the browser tab icon) and the portal's `apps.json` points at it on this app's origin; `favicon.svg` is gone.

## [0.2.1]

### Added
- **Single sign-out (OIDC Back-Channel Logout, receiving side).** Signing out of any portal app now ends this app's session too: the identity provider posts a signed `logout_token` to `POST /api/v1/auth/oidc/backchannel-logout` and every session of that user is ended, so another app can no longer stay signed in as the previous user. Comes with `com.javanix.portal:identity` 0.2.0 (was 0.1.3); the sign-in now indexes the session by the IdP subject. **Sessions created before this version are not ended by it**: sign in again once.
- Chart: the NetworkPolicy admits the identity provider's namespace (`networkPolicy.appClientsNamespaceLabels: kubernetes.io/metadata.name: idp`) so its server can reach that endpoint.

### Changed
- The signed-in user (`/me`) is asked again whenever the tab regains focus, so a session that ended elsewhere takes the page to the sign-in screen without a reload (until now only a failing request did).
- The sign-in screen's session-ended notice also appears when `/me` itself answers 401 (it showed only after another request failed).
- Frontend: `@javanix-portal/widgets` 0.3.2 -> 0.3.4. The sign-in screen pieces come from it (`SessionEndedNotice`, `SignInLink`, `SIGN_IN_PATH`), the local `sessionEnded` module is gone. The address the server returns on sign-out is now checked (`safeRedirect`): only http(s) or a path of this origin is followed.

### Fixed
- The avatar loads a picture sized to its tile instead of the full-size GitHub image, shows the letter tile while it loads and retries a failed load once, so it no longer stays a letter until the page is refreshed (widgets 0.3.3).

## [0.2.0]

UX polish after the owner's review (change `ux-polish`, `docs/openspec/changes/ux-polish/`).

### Added
- Clusters: flags that are close on the screen are one circle in the colour of the project with their number; a press zooms in. The selected flag and every flag during a drag stay single; threads of existing connections are still drawn.
- "Fit to project" is a map control under the zoom buttons.
- "Connect to…" opens a searchable list of the pins that can take the connection, then the transport choice.
- Sign-in page: a faded, read-only preview of the app (header, side panel, the sample trip on the real map) behind the card; static fixture, lazy chunk, off with reduced transparency.
- Site icon (`frontend/public/favicon.svg`).
- Project actions (Rename, Colour, Duplicate, Share, Delete) are a drop-down under the project name in the header of the shell.

### Changed
- A thread is pulled from the flag itself, as in the skills map: a mouse drags at once, a finger arms it by holding for about 0.4 s (a swipe still pans, a longer hold opens the menu). The connect handle is gone.
- A press on a connection shows a read-only card ("A – B" and the mode); the mode is changed only in the context menu (right click, long press).
- Side navigation: no "Projects" entry; a shared project carries the widgets' badge instead of the word "Shared" (spoken to assistive technology); `/` opens the last open project. The project screen has no top bar where the side navigation is shown (phones and the shared view keep it).
- The share link is `<origin>/s/{token}`.

### Fixed
- Shared links did not open: the server built `/shared/{token}`, the app serves `/s/{token}`.
- A thread dragged from a pin could stay on the map until Escape (pointer released outside the window, lost capture, window blur). It is removed now.
- Rail tooltips of the collapsed side navigation were painted under the map.
- The map did not resize when the side navigation was collapsed or expanded.

### Removed
- The choice of the other end of a connection by a press on the map, and its banner.
