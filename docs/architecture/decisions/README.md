# Architecture decisions

One file per decision. The status is at the top of each file.

| ADR | Decision |
|---|---|
| [ADR-0001](0001-independent-modules-monolith-microservices.md) | Independent modules (superseded by 0010) |
| [ADR-0002](0002-build-tooling-and-versions.md) | Build tooling and versions |
| [ADR-0003](0003-map-data-self-hosted.md) | Map data is self-hosted and loaded by ops tooling |
| [ADR-0004](0004-authentication-and-identity.md) | Authentication and identity (superseded by 0011) |
| [ADR-0005](0005-postgresql-and-data-model.md) | PostgreSQL and data model |
| [ADR-0006](0006-offline-first-web-app.md) | Offline-first web app |
| [ADR-0007](0007-deployment-and-reverse-proxy.md) | Deployment and the reverse proxy (superseded by 0012) |
| [ADR-0008](0008-rest-api-conventions.md) | REST API conventions |
| [ADR-0009](0009-pins-internal-structure-modulith.md) | Internal structure of the pins capability (Spring Modulith) |
| [ADR-0010](0010-one-modular-monolith.md) | One modular monolith |
| [ADR-0011](0011-oidc-through-the-portal-idp.md) | Identity through the portal's OIDC provider |
| [ADR-0012](0012-deployment-on-the-portal.md) | Deployment on the portal |

Shared portal decisions and current build policy live in
[infrastructure architecture](https://github.com/javanix-portal/infrastructure/blob/main/docs/architecture/README.md)
and [build standards](https://github.com/javanix-portal/infrastructure/blob/main/docs/standards/build.md).
Earlier ADRs retain their original rationale. Applications keep independent builds and local version catalogs;
shared documentation defines the common baseline and dependency-update policy.
