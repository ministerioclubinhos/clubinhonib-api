# Claude Project Instructions — Clubinho NIB Backend

Read and comply with [`AGENTS.md`](AGENTS.md), [`docs/CLUBINHO_BACKEND_BEST_PRACTICES.md`](docs/CLUBINHO_BACKEND_BEST_PRACTICES.md), [`AI_DATABASE_CHANGE_REQUIREMENTS.md`](AI_DATABASE_CHANGE_REQUIREMENTS.md) for database work, and applicable error/domain documentation before modifying this repository.

Mandatory summary:

- This API is NestJS 11 with TypeScript, TypeORM, and MySQL.
- Controllers handle HTTP; services handle use cases; repositories handle persistence; providers handle external integrations.
- Services MUST NEVER manipulate the database directly — they MUST ALWAYS delegate persistence to repositories. A service in module A MUST NEVER call a repository from module B; it MUST ALWAYS call module B's service.
- When creating or editing any module, services MUST ALWAYS be split into separate operation files: create, get, update, and delete.
- Always use explicit input DTOs (request/query) and output DTOs (response contracts) for everything; do not expose raw entities. ALWAYS create dedicated files for `types` and `constants`, ALWAYS use domain enums for finite sets (no magic strings), ALWAYS create dedicated `utils` files for pure functions/logic, and NEVER use `any` under any circumstances.
- Enforce role, assigned-club scope, ownership, errors, privacy, statistics scope, and transactions in the API.
- Toda notificação por e-mail fica atrás de uma feature flag PRÓPRIA — uma flag por notificação, nunca compartilhada com a flag do recurso de origem, nunca ausente. Um e-mail novo exige, em conjunto: valor em `EmailNotification`, chave `email_*` em `FeatureFlagKeys`, o par em `EMAIL_NOTIFICATION_FLAGS`, a flag semeada em `DEFAULT_FEATURE_FLAGS` com `enabled: false` (só a recuperação de senha nasce ligada), e o envio passando por `EmailService.dispatch`/`dispatchBulk`. Ver `docs/email.md`.
- Every schema migration must come from the official TypeORM CLI/core `migration:generate` command. Never use `migration:create`, create/edit migrations manually, or use `synchronize` to deploy schema changes.
- When a backend change creates or modifies a database schema or feature flow, create its PlantUML diagram if missing or update the existing one under `docs/diagrams/database/` or `docs/diagrams/flow/<feature-name>/`. Leave diagrams outside the current change untouched. Whenever a diagram is created or edited, ALWAYS generate its `.png` immediately (`npm run diagrams:generate`).
- Behavior changes require Jest tests and synchronized docs.
- Mandatory before every push (Rodolfo, 2026-12-25): after every change, run all four checks locally and only push when all are green, using the exact CI commands — `JWT_SECRET=ci-test-jwt-secret-not-for-production JWT_EXPIRES_IN=1h JWT_REFRESH_SECRET=ci-test-jwt-refresh-not-for-production npm test` (dummy JWT, same as the deploy gate), `npx tsc --noEmit`, `npx eslint "src/**/*.ts" --max-warnings=0`, and `npx prettier --check "src/**/*.ts"` (migrations are ignored via `.prettierignore`; never edit them). Do not substitute `npm run lint`/`npm run format`. See `AGENTS.md` Verification.
- Run every test, type-check, lint, build or Playwright command limited in CPU and RAM (`nice -n 19 systemd-run --user --scope -p MemoryMax=3G -p CPUQuota=200%`, `--workers=1`/`--maxWorkers=1`, `NODE_OPTIONS=--max-old-space-size=2048`); unlimited runs freeze the machine. See `AGENTS.md`.

If this summary and the detailed guide differ, the detailed guide controls.
