# Change: legal-pages

Pin-map links to the portal's Privacy Policy and Terms of Use (texts and hosting: `infrastructure/portal/README.md`, "Legal pages").

- The sign-in page shows `PortalLegalLinks` and Settings > About the two rows (`AboutGroup appsUrl`) of `@javanix-portal/widgets`; the links come from the portal's `apps.json` (`portal.privacyUrl`, `termsUrl`). No app configuration, no own pages.
- `GET /api/v1/portal` (only the `apps.json` address) is public, because the sign-in screen needs it without a session.
- Owner decisions: no cookie banner, no analytics, GitHub avatars not proxied. Needs a widgets release with these components before the frontend builds.
