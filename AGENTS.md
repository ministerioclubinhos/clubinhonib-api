# Repository Instructions — Clubinho NIB Backend

## Scope

These instructions apply to the entire `clubinhonib-api` repository.

## Mandatory Source of Truth

Before modifying any source, test, configuration, database, or documentation file, read and comply with:

- [`docs/CLUBINHO_BACKEND_BEST_PRACTICES.md`](docs/CLUBINHO_BACKEND_BEST_PRACTICES.md)
- [`AI_DATABASE_CHANGE_REQUIREMENTS.md`](AI_DATABASE_CHANGE_REQUIREMENTS.md) for every database, entity, relation, index, or schema change.
- [`docs/error-handling.md`](docs/error-handling.md) for the error envelope and catalog.
- [`docs/implemented-rules.md`](docs/implemented-rules.md) for domain behavior.

The backend best-practices document is the canonical detailed guide. This file is the always-loaded entrypoint and does not replace it.

## Repository Context

- Application: Clubinho NIB API.
- Stack: NestJS 11, TypeScript, TypeORM, MySQL, class-validator/class-transformer, JWT/Passport, Jest, and Supertest.
- Frontend consumer: sibling repository `../clubinhonib-app`.
- User-facing messages: Portuguese. Engineering documentation and code identifiers: English.

## Non-Negotiable Rules

1. Controllers contain HTTP concerns and delegate use cases. They must not access TypeORM, implement business rules, or call third-party APIs directly.
2. Services own business rules and orchestration. Services MUST NEVER manipulate the database or call TypeORM directly — they MUST ALWAYS delegate database access and persistence to repositories. A service in module A MUST NEVER inject or call a repository from module B; cross-module interaction MUST ALWAYS be performed by calling module B's service contract. When creating or editing any module, services MUST ALWAYS be split into separate operation-focused files: `create`, `get`, `update`, and `delete`. Repositories own database access. Providers own AWS, Twilio, Google, email, and other external integrations.
3. Every endpoint and operation MUST define explicit input DTOs (request body/query/params) and explicit output DTOs (response DTOs) for everything. Do not bind requests directly to entities or expose raw, unrestricted entities.
4. NEVER use `any` under any circumstances. Use explicit types for everything and narrow `unknown` at boundaries. ALWAYS use domain enums for roles, statuses, weekdays, categories, attendance values, and finite sets (never magic strings).
5. ALWAYS create dedicated files for `types` (`types.ts` or DTO files) and `constants` (`constants.ts`) — never declare types, interfaces, magic numbers, or config constants inline inside controllers, services, repositories, or providers.
6. ALWAYS create dedicated `utils` / helper files for reusable pure domain logic, formatters, and data transformations instead of duplicating logic inline inside controllers, services, or repositories.
7. Enforce authentication, role, assigned-club scope, ownership, and feature flags consistently across list, detail, mutation, statistics, and export endpoints.
8. Use established application exceptions and the global `{ success: false, error: ... }` envelope. Preserve specific error codes.
9. Multi-write operations require a transaction, and every write inside it must use the same transactional `EntityManager`.
10. Every schema migration MUST be generated automatically by the official TypeORM CLI/core through `migration:generate`, using the repository `DataSource` and the entity/schema diff. Never use `migration:create`, create or edit a migration manually, or use `synchronize` as the deployment mechanism. If generated output is wrong, fix the entities or `DataSource` and regenerate it.
11. Every e-mail notification MUST sit behind its own feature flag — one flag per notification, never shared with the flag of the feature that originates it, and never absent. A new e-mail requires, together: a value in `EmailNotification`, an `email_`-prefixed key in `FeatureFlagKeys`, the pair in `EMAIL_NOTIFICATION_FLAGS`, the flag seeded in `DEFAULT_FEATURE_FLAGS` as `enabled: false` (only password recovery is seeded on) with empty `targetRoles`, and a send method routed through `EmailService.dispatch`/`dispatchBulk`. See [`docs/email.md`](docs/email.md).
12. Never log tokens, passwords, authorization headers, children's data, guardian details, uploaded contents, or unnecessary personal data.
13. Every behavior change requires tests. Bug fixes require a regression test. External services and databases must be mocked.
14. Update API docs, implemented rules, error docs, and automation examples when their behavior changes.
15. When a backend change creates or modifies a database schema or feature flow, maintain its PlantUML diagram under `docs/diagrams/`: create the affected diagram if it does not exist, or update it if it already exists. Leave diagrams for schemas and features outside the current change untouched. Database diagrams belong in `docs/diagrams/database/`; feature diagrams belong in `docs/diagrams/flow/<feature-name>/`, with a dedicated folder containing the `.puml` source and `.png` export. Whenever a diagram is created or edited, render its `.png` immediately via `npm run diagrams:generate`.
16. Do not modify environments, deployments, infrastructure, shared databases, or production data without explicit authorization.
17. Preserve unrelated user changes and keep the final diff limited to the requested outcome.

## Required Implementation Workflow

1. Read the complete affected module and trace controller → service → repository/provider → DTO.
2. Verify guards, club scope, relations, statistics definitions, transactions, and error contracts.
3. Implement the smallest cohesive change using dependency injection and explicit types.
4. For schema changes, follow `AI_DATABASE_CHANGE_REQUIREMENTS.md` and let TypeORM generate the migration before continuing.
5. Add or update unit/integration tests and contract/domain documentation.
6. Run the four mandatory local checks in [Verification](#verification--mandatory-before-every-push) and inspect the final diff. Never push with any of them red or skipped.

When existing code conflicts with the canonical guide, do not copy the inconsistency and do not perform an unrelated mass refactor. Apply the standard within scope and report remaining debt.

## Running tests and heavy checks (CPU and RAM limits)

Tests, type-check, lint, build, Playwright and the dev servers started for them can freeze the developer's machine. **Every** such command MUST run limited in CPU and RAM, one process at a time:

```bash
LIMIT="nice -n 19 systemd-run --user --scope -q -p MemoryMax=3G -p CPUQuota=200%"
$LIMIT env NODE_OPTIONS='--max-old-space-size=2048' npx jest <path> --maxWorkers=1
```

- Playwright: always `--workers=1 --trace off`. Jest: always `--maxWorkers=1` (or `--runInBand`). Never run suites in parallel.
- Put a `timeout` on long runs and prefer the narrowest target (one spec, `-t "name"`) before the full suite.
- A secondary API or app started only for a test run (for example a `fake` AI instance on another port) is also started under `$LIMIT`, and stopped when the run ends.
- If `systemd-run` is unavailable, fall back to `nice -n 19` + `taskset -c 0,1` + `NODE_OPTIONS=--max-old-space-size=2048`.
- Do not skip the limits "just this once": an unlimited run is what freezes the machine.

## Verification — mandatory before every push

Rule from Rodolfo (2026-12-25): after **every** change, run unit tests, TypeCheck, lint, and Prettier **locally, before pushing**, so the change does not break in the GitHub workflows. All four must pass; do not push or open/update a PR with any of them red or skipped. If one fails, fix it and re-run it (and any check the fix could affect) until all four are green.

Use exactly the same commands as the CI workflows (`.github/workflows/unit-tests.yml`, `typecheck.yml`, `lint.yml`, `prettier.yml`), one at a time and under the CPU/RAM limits in the section above (prefix each with `$LIMIT env NODE_OPTIONS='--max-old-space-size=2048'`):

```bash
JWT_SECRET=ci-test-jwt-secret-not-for-production JWT_EXPIRES_IN=1h JWT_REFRESH_SECRET=ci-test-jwt-refresh-not-for-production npm test
npx tsc --noEmit
npx eslint "src/**/*.ts" --max-warnings=0
npx prettier --check "src/**/*.ts"
```

- The JWT values above are the dummy CI values, identical to the deploy test gate in `.github/workflows/deploy-prod.yml`; they are not production secrets. Without them the unit suite does not boot.
- Do not substitute `npm run lint` (it runs ESLint with `--fix`, rewrites files, and also covers `test/`) or `npm run format` (Prettier `--write` reformats the repo). To fix a formatting failure, run `npx prettier --write` only on the files you changed, then re-run the `--check` command above.
- Migrations under `src/database/migrations/` are ignored by Prettier via `.prettierignore` (and by ESLint via `eslint.config.mjs`) because they are generated and must not be edited. Never edit or reformat a migration to make a check pass.
- Additional checks proportional to the change (for example `npm run build` or `npm run test:cov`) still apply on top of these four; they never replace them.

A change is incomplete if any of the four mandatory checks fails.
