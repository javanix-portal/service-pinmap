## MODIFIED Requirements

### Requirement: Public endpoints
The geo endpoints, the read of a shared project by token, `GET /api/v1/info` and `GET /api/v1/portal` SHALL be reachable without a session. All other endpoints SHALL require one.

#### Scenario: Anonymous geo
- WHEN an anonymous client calls `GET /api/v1/geo/cities/nearby`
- THEN the response is 200 and no session is created

#### Scenario: Anonymous portal address
- WHEN an anonymous client calls `GET /api/v1/portal`
- THEN the response is 200 with the address of `apps.json` and no session is created

### Requirement: Portal information
`GET /api/v1/portal` SHALL return the public URL of `apps.json` (empty means no app switcher), which the shell's app switcher and the sign-in screen use to read the portal's app list and portal-wide links (privacy policy, terms of use). The links themselves are not part of this API and not configuration of the app.

#### Scenario: Not configured
- WHEN `portal.apps-url` is empty
- THEN the response has an empty URL and the SPA shows no switcher and no portal links

### Requirement: Delete my account
A signed-in user SHALL be able to delete their account in this app (`DELETE /api/v1/me`). It SHALL remove the user, their credentials, settings, projects, pins, share links and sessions, and SHALL leave nothing of theirs in this app behind. Other users' data SHALL NOT change. A share link of a deleted project stops working. The web flow "Account deletion is portal-wide" no longer calls this endpoint; the endpoint stays as the API for deleting the data of this app alone.

#### Scenario: Delete
- WHEN a user deletes their account
- THEN their data is gone, the session ends, and a share link of their project returns 404

#### Scenario: Signing in again
- WHEN the same person signs in again afterwards
- THEN a new user is created and receives the sample project

#### Scenario: Isolation
- WHEN user A deletes their account
- THEN user B's projects and pins are unchanged

## ADDED Requirements

### Requirement: Erasure ordered by the identity service
The app SHALL implement the shared library's `AccountErasure` hook, which the library calls when the identity service's back-channel logout token carries the event `urn:javanix-portal:event:account-deleted`. `erase(sub)` SHALL remove the account whose `oidc` credential has `external_id` equal to `sub` exactly as "Delete my account" does (user, credentials, settings, projects, pins, connections, share links and every session), in one transaction. It SHALL be idempotent: an unknown `sub` is a success that changes nothing. A failure SHALL propagate, so that the library answers 5xx and the identity service retries. Other users' data SHALL NOT change.

#### Scenario: Erase
- WHEN the identity service reports the deletion of the subject of user A
- THEN A's account, data and sessions are gone and user B's data and sessions are unchanged

#### Scenario: Repeated or unknown
- WHEN the same subject is reported again, or a subject that never signed in here
- THEN nothing changes and the call succeeds
