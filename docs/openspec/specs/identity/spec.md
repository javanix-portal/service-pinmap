# Identity specification

Common OIDC/session/CSRF/logout/header and test requirements are inherited from the
[platform authentication contract](https://github.com/javanix-portal/infrastructure/blob/main/docs/contracts/application-platform-v1.md#shared-authentication-requirements)
and [development standards](https://github.com/javanix-portal/infrastructure/blob/main/docs/standards/development.md#identity-data-and-ui).
This specification owns the application's account model and data lifecycle. The REST shape is api/openapi.yaml;
app-specific public paths/CSP/settings are in docs/infra-contract.md and the runtime configuration.

### Requirement: Account provisioning
The application SHALL map a validated IdP sub to one app-owned user and an oidc credential. First login SHALL
publish UserCreatedEvent once and create the sample project.
Returning login SHALL use the same user without reseeding; the display name and avatar come from the current login session, not from stored data. Disabled users SHALL not authenticate.

#### Scenario: First and returning login
- WHEN the same validated sub signs in twice
- THEN one app user exists, the creation event is published once and user changes to sample data survive

### Requirement: Current user and sign-out
A signed-in user SHALL be able to read their profile with `GET /api/v1/me` (the SPA cannot read the cookie) and to sign out with the shared logout flow defined by the platform contract.

#### Scenario: Not signed in
- WHEN `GET /api/v1/me` is called without a session
- THEN the response is 401

#### Scenario: Sign out
- WHEN the user signs out
- THEN the session is invalid and the response carries the end-session URL

### Requirement: Public endpoints
The geo endpoints, the read of a shared project by token and `GET /api/v1/info` SHALL be reachable without a session. All other endpoints SHALL require one.

#### Scenario: Anonymous geo
- WHEN an anonymous client calls `GET /api/v1/geo/cities/nearby`
- THEN the response is 200 and no session is created

### Requirement: Export of my data
A signed-in user SHALL be able to download all their data as one JSON document (`GET /api/v1/me/export`): the profile, the settings, and every project with its colour, its share state (whether a link is active and since when, never the token), its pins and its connections. The export SHALL contain nothing of other users, and no secrets.

#### Scenario: Export
- WHEN a signed-in user exports their data
- THEN the document holds their profile, settings, projects (with colour), pins and connections, and nothing of another user

#### Scenario: Not signed in
- WHEN the endpoint is called without a session
- THEN the response is 401

### Requirement: Delete my account
A signed-in user SHALL be able to delete their account (`DELETE /api/v1/me`). It SHALL remove the user, their credentials, settings, projects, pins, share links and sessions, and SHALL leave nothing of theirs behind. Other users' data SHALL NOT change. A share link of a deleted project stops working.

#### Scenario: Delete
- WHEN a user deletes their account
- THEN their data is gone, the session ends, and a share link of their project returns 404

#### Scenario: Signing in again
- WHEN the same person signs in again afterwards
- THEN a fresh account with the same id (the IdP subject) is created and receives the sample project

#### Scenario: Isolation
- WHEN user A deletes their account
- THEN user B's projects and pins are unchanged
