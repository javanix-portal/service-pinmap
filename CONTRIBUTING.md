# Contributing to Pin-map

Read [portal development standards](https://github.com/javanix-portal/infrastructure/blob/main/docs/standards/development.md),
[local review rules](docs/REVIEW_LESSONS.md) and [contributor instructions](CLAUDE.md).
Current behaviour: docs/openspec/specs; REST source: api/openapi.yaml. Update the proposal/spec/API before behavioural code.

## Development and checks

Use the [shared local workflow](https://github.com/javanix-portal/infrastructure/blob/main/docs/runbooks/local-development.md) for platform setup;
the supported full Pinmap install and its map-data Jobs are in [chart operations](deploy/chart/README.md).
Frontend package access: [widgets installation](https://github.com/javanix-portal/ui-widgets/blob/main/README.md#install-github-packages).
The [browser harness](frontend/e2e/README.md) provides signed-in test screens; it is not a production login bypass.

```bash
(cd backend && ./gradlew check)
(cd frontend && npm ci && npm run lint && npm run typecheck && npm test -- --run && npm run build && npm run api:lint)
../internal-ci/scripts/ci/chart-static.sh deploy/chart deploy/chart/ci/values-ci.yaml deploy/ci/chart-checks.sh 'StatefulSet|Secret'
deploy/ci/tools-tests.sh
```

Use JDK from the backend toolchain and Node from frontend/.node-version. Backend integration tests need Docker.
check includes the bounded-memory scaleTest. API types/interfaces are generated; do not edit the generated files.

English in code/docs/specs; no emoji in docs/commits. Native compatibility and shared runtime/security rules follow the portal baseline.
Fork package access may restrict CI; a maintainer can verify the change from an authorized repository branch.
