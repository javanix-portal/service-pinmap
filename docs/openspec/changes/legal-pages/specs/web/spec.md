## ADDED Requirements

### Requirement: Legal links
The sign-in page SHALL show links to the portal's Privacy Policy and Terms of Use, and the About group of Settings SHALL show a row for each, when the `portal` object of the portal's `apps.json` gives the addresses (both, for the sign-in page); otherwise nothing is shown. The address of `apps.json` SHALL come from `GET /api/v1/portal`, which SHALL be reachable without a session and return only that address. The app SHALL NOT have its own legal pages or hold these addresses in its configuration.

#### Scenario: Signed out
- WHEN a visitor without a session opens the sign-in page and `apps.json` gives both addresses
- THEN the two links are shown and no session is created

#### Scenario: Not known
- WHEN `apps.json` gives no address, or is unreachable and not cached
- THEN no legal link and no empty row is shown

### Requirement: Account deletion is portal-wide
The confirmation of "Delete account" SHALL be the only confirmation and SHALL state in plain words, in the language of the user (en, ru, uk), that the account is deleted in the whole Javanix portal (RWX, Skill Tree, Pin-map) and not just in this app, that this cannot be undone, that "Export my data" exports only this app's data so each app in use should be exported before deleting, and that the deletion happens right after confirming, after which the user is taken to the portal page. On confirmation the app SHALL NOT call `DELETE /api/v1/me`; it SHALL send `POST /account/delete` (same origin, session cookie, header `X-XSRF-TOKEN` from the `XSRF-TOKEN` cookie), served by the shared identity library, which answers 200 `{"redirect": <url> | null}` once the identity service has erased the identity (the app's data follows by the back-channel event, see "Erasure ordered by the identity service"). On 200 the app SHALL send the browser to `redirect` if it is an http(s) or same-origin URL, else to `/`. While the request runs and after a success the dialog SHALL stay busy, so that a second tap sends nothing. Any non-2xx answer or network failure means nothing was deleted: the dialog SHALL be enabled again and stay open with the text "Could not delete the account. Nothing was deleted; try again." (en, ru, uk).

#### Scenario: Portal deletion
- WHEN the user confirms and the answer is 200 with a redirect
- THEN one `POST /account/delete` with the CSRF header was sent, the browser goes to the redirect, and the screen is not reset before it leaves

#### Scenario: No redirect
- WHEN the answer is 200 with `redirect` null (or an unsafe URL)
- THEN the browser goes to `/`

#### Scenario: Failure
- WHEN the answer is 502 or any other non-2xx, or the network fails
- THEN the dialog stays open, enabled, with the error text, and confirming again sends a new request

#### Scenario: Second tap
- WHEN the user taps the confirm button again while the request or the navigation is in flight
- THEN nothing more is sent
