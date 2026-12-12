# Change: legal-pages

Pin-map links to the portal's Privacy Policy and Terms of Use (texts and hosting: `infrastructure/portal/README.md`, "Legal pages").

- The sign-in page shows `PortalLegalLinks` and Settings > About the two rows (`AboutGroup appsUrl`) of `@javanix-portal/widgets`; the links come from the portal's `apps.json` (`portal.privacyUrl`, `termsUrl`). No app configuration, no own pages.
- `GET /api/v1/portal` (only the `apps.json` address) is public, because the sign-in screen needs it without a session.
- Owner decisions: no cookie banner, no analytics, GitHub avatars not proxied. Needs a widgets release with these components before the frontend builds.
- Deleting an account is portal-wide and the app's dialog is the only confirmation: on confirm the app sends `POST /account/delete` (same origin, session cookie, CSRF header; no `DELETE /me` first), served by the shared identity library; it answers 200 `{"redirect": url | null}` after the identity service has erased the identity, and the browser goes to that http(s) or same-origin URL, else to `/`. Any non-2xx answer (the library gives 502 `idp_unreachable`) means nothing was deleted: the dialog stays open with an error and can be confirmed again. The app's data is erased by the IdP's back-channel account-deleted event through the library SPI `AccountErasure` (needs the library version that has it). The dialog says that "Export my data" covers only this app. `DELETE /api/v1/me` and the adapter stay.
