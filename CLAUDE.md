# CLAUDE.md

Playwright + TypeScript test framework for the Rolnopol app (https://github.com/jaktestowac/rolnopol).
The README has the human-facing docs (architecture, test catalogue, environments). This file holds the rules
for changing the code. Layer-specific rules live in `src/CLAUDE.md` and `tests/CLAUDE.md`.
Step-by-step procedures for adding coverage are project skills in `.claude/skills/`: `add-api-test`,
`add-ui-test`, `add-mocked-test`. Before committing or merging, run `review-changes`.

## Commands

```bash
npm run test:unit        # framework self-tests, no app needed (skips the health check)
npm run test:api         # needs Rolnopol on BASE_URL (default http://localhost:3000)
npm run test:ui
npm run test:mocked      # app serves only the static files; every /api call is mocked
npm test                 # everything
npm run lint && npm run typecheck && npm run format:check   # quality gate, same as CI
```

Run one test: `npx playwright test tests/api/fields.spec.ts --project=api -g "creates"`.
Check stability before calling a test done: `--repeat-each=3 --workers=4`.

Rolnopol must be running for api/ui/mocked: `npm run app:setup` clones it to `../rolnopol` at the commit CI
pins (it reads `ROLNOPOL_REF` from the workflow); then `npm start` there, or `npm run test:with-app`.
If it is down, the run stops at once with "Rolnopol not reachable at …".

## Architecture (do not blur the layers)

- `config/`: env loading and validation (`env.ts`), health check, global setup. Nothing test-specific.
- `src/`: reusable framework code: API clients, page objects, fixtures, factories, mocks, routes.
- `tests/`: specs only. No selectors, no raw HTTP paths, no literal test data (see `tests/CLAUDE.md`).

Every API path and UI route is defined once, in `src/config/routes.ts`. Specs import `test`/`expect`
from `@src/fixtures`, never from `@playwright/test` (unit self-tests are the exception).

## Working rules

- TDD: write or adjust the test first and watch it fail for the right reason, then implement.
- Before claiming done: run lint, typecheck, format:check and the affected project(s), and read the output.
- Verify app behaviour against the Rolnopol source (`../rolnopol/public/js`, `../rolnopol/api`) or the live
  API with curl before encoding it. The plan was wrong several times about selectors, messages and
  response shapes.
- When the app is wrong, pin the current behaviour, add an `issue` annotation, and document it in the
  README's "Known application defects" section. Do **not** use `test.fail()`: it hides every other
  failure, including the unmocked-call guard.

## Comments

- Prefer self-explanatory code: a precise name or a small extracted function beats a comment.
- Comment only what the code can't say: **why**, mostly a Rolnopol quirk or race the code works around
  (`FieldsPage.openAddFieldModal`, field cleanup before the user delete), a pinned defect, or a platform
  workaround. Keep it to one or two lines and name the app file when it helps.
- No comments that restate the code or the name, and no JSDoc that repeats these CLAUDE.md files.
- Test-case tables may document a field whose name alone is unclear (e.g. what completes the title).

## Git and PRs

- Conventional Commits: `feat(scope):`, `fix(scope):`, `test(api|ui|mocked|unit):`, `chore:`, `ci:`, `docs:`,
  `refactor:`. Keep commits small: one logical change each (e.g. client, then fixture, then spec).
- Git hooks (husky, installed by `npm install`): pre-commit runs ESLint and Prettier on staged files, commit-msg
  runs commitlint. Fix what they report; don't bypass them with `--no-verify`.
- One branch per feature (`feat/…`, `test/…`, `fix/…`, `ci/…`, `docs/…`) and one PR each.
  The repository owner merges; never merge yourself.
- Never commit `.env.local` or other secrets. Only `.env.example` and `.env.ci` are tracked.

## Gotchas

- **Persistent app DB:** Rolnopol stores data in JSON files, so data accumulates between local runs, and user
  ids are **reused** after deletion. Never assert list lengths or "first row" against the real app.
- **Rate limit:** 100 API requests per 30 s per IP; login/register have their own limit of 1000. The API
  clients send `SYNTHETIC_TOKEN`, which exempts them when Rolnopol has the same value in its `.env`; global
  setup warns when it doesn't. Browser requests carry no token (the header would also go to other origins),
  so `--repeat-each` loops of UI tests still hit the limit: run them on an unthrottled `NODE_ENV=test` copy
  (see `review-changes`).
- **Windows:** `.gitattributes` forces LF (Prettier requires it). npm scripts must use `cross-env`, not
  `VAR=x cmd`.
- **ESM project** (`"type": "module"`, faker v10 is ESM-only): use `import`, and avoid `__dirname` (use
  `import.meta.dirname`).
- TypeScript 7 does the type check (`typescript-7` package). The `typescript` package is the 6.0 compatibility
  build, kept because typescript-eslint needs the 6.0 API; `overrides` pins it to 6.0.x (typescript-eslint
  supports `<6.1`). Use `npm run typecheck` for 7 and `npx tsc6` for 6.0; don't rely on bare `npx tsc`, which
  either package can provide. For VS Code's workspace TypeScript, point `typescript.tsdk` at
  `node_modules/@typescript/old/lib` (`node_modules/typescript/lib` has no `tsserver.js`).
- No `baseUrl` in tsconfig; path aliases `@src/*` and `@config/*` are relative. Import across folders through
  them; `../` imports fail lint (`no-restricted-imports`), `./` within a folder is fine.
