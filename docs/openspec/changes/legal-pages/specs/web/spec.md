## ADDED Requirements

### Requirement: Legal links
The sign-in page SHALL show links to the portal's Privacy Policy and Terms of Use, and the About group of Settings SHALL show a row for each, when the `portal` object of the portal's `apps.json` gives the addresses (both, for the sign-in page); otherwise nothing is shown. The address of `apps.json` SHALL come from `GET /api/v1/portal`, which SHALL be reachable without a session and return only that address. The app SHALL NOT have its own legal pages or hold these addresses in its configuration.

#### Scenario: Signed out
- WHEN a visitor without a session opens the sign-in page and `apps.json` gives both addresses
- THEN the two links are shown and no session is created

#### Scenario: Not known
- WHEN `apps.json` gives no address, or is unreachable and not cached
- THEN no legal link and no empty row is shown
