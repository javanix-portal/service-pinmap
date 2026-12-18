# Contributor instructions

Read [portal development standards](https://github.com/javanix-portal/infrastructure/blob/main/docs/standards/development.md)
and [local review rules](docs/REVIEW_LESSONS.md). Shared rules are maintained centrally.

## Workflow and sources

- English in code/docs/specs; no emoji in docs or commits. Change the OpenAPI contract/spec before behavioural code.
- Current requirements: docs/openspec/specs. Proposals/deltas/tasks: docs/openspec/changes. Completed changes remain in changes/archive as history.
- [README](README.md) is the command/documentation entry point; [OpenSpec context](docs/openspec/project.md) maps capabilities.
- Application code is under backend/src/main/java/com/javanix/pinmap; frontend/src/api/schema.d.ts is generated and must not be edited.
- Resolve ambiguities in a requirement explicitly. Review rules needing an exception must be discussed and recorded.

## Local constraints

- geo.internal.nearby is the only home for handwritten geo formulas. C-locale non-ASCII case folding uses ICU und-x-icu.
- Pins/connections/share links are isolated through their owned project; preserve its locking and ownership checks. Graph and idempotent-write semantics: ADR-0005/0008 and the pins spec.
- Tiles/glyphs/sprites/GeoNames are loaded by app chart Jobs and served by nginx, never by Java or third-party map services at runtime.
- Read docs/REVIEW_LESSONS.md for MapLibre sizing/worker rules and the bounded-memory test exception.
- When the user explicitly marks code ready to commit, perform the repository's cleanup/review before committing; do not infer commit authorization from a code change request.

## Verification

Backend: run the README checks; narrow a run with ./gradlew test --tests '*ModulesTests' from backend/.
./gradlew check also runs scaleTest in a 128 MB heap; keep it separate from ordinary tests.
Frontend commands are in frontend/package.json. Browser harness: frontend/e2e/README.md.
Chart-specific checks are in deploy/ci; shared checks/versioning/image smoke belong to internal-ci.
A change to shared security, generic errors or testkit belongs in shared-java-libs and is consumed through a version bump.

Shared Claude roles: [product agents](https://github.com/javanix-portal/infrastructure/blob/main/docs/agents.md).
