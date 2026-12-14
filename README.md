# Rolnopol – Playwright test framework

[![tests](https://github.com/dolszews/rolnopol-playwright-tests/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/dolszews/rolnopol-playwright-tests/actions/workflows/e2e.yml)

Test automation framework for [Rolnopol](https://github.com/jaktestowac/rolnopol), built from scratch with
**Playwright + TypeScript**. It covers the app's API, its UI user journeys and frontend integration on a
mocked API, and runs the same way locally and in GitHub Actions.

**Found along the way:** five application defects, each pinned by a test and documented in
[Known application defects](#known-application-defects). The two most serious cross account borders: a farmer can
add a field to someone else's account, and deleting someone else's field wipes its staff assignments. The others: the
fields API saves invalid fields, and the fields page hides two errors: a failed load shows "No fields found.", and a
failed save shows nothing.

```
npm ci && npx playwright install chromium
npm run app:setup       # once: Rolnopol at the commit CI uses, into ../rolnopol
npm run test:with-app   # Playwright starts Rolnopol, runs everything, stops it
```

## Contents

- [Tech stack and why](#tech-stack-and-why)
- [Architecture decisions](#architecture-decisions)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Test strategy](#test-strategy)
- [Test catalogue](#test-catalogue)
- [Environments](#environments)
- [Reporting](#reporting)
- [CI](#ci)
- [AI-assisted development](#ai-assisted-development)
- [Assumptions and limitations](#assumptions-and-limitations)

## Tech stack and why

| Tool                                                                      | Why                                                                                                                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Playwright Test**                                                       | One runner for API (`request`), UI (browsers) and network mocking (`page.route`), with fixtures, parallelism, sharding, traces and reporters built in. |
| **TypeScript** (`strict`, `noUncheckedIndexedAccess`)                     | API shapes, page objects and fixtures are typed end to end; mistakes fail `npm run typecheck`, not a test run.                                         |
| **zod** + **dotenv**                                                      | Environment config is validated on load: a typo in `BASE_URL` fails at startup with a readable message.                                                |
| **@faker-js/faker**                                                       | Unique, valid test data on every run (needed because Rolnopol keeps its data between runs).                                                            |
| **ESLint** (`typescript-eslint` type-checked, `eslint-plugin-playwright`) | Catches floating promises, `waitForTimeout`, `force: true`, missing assertions and similar test smells.                                                |
| **Prettier**                                                              | Consistent formatting, checked in CI.                                                                                                                  |
| **cross-env**                                                             | npm scripts work the same on Windows and Linux.                                                                                                        |
| **husky** + **lint-staged** + **commitlint**                              | Git hooks: ESLint and Prettier fix the staged files on commit, and the message must follow Conventional Commits. CI stays the real gate.               |
| **GitHub Actions**                                                        | Quality gate, then sharded e2e against a pinned Rolnopol commit, then one merged HTML report.                                                          |

**Why two TypeScript packages:** TypeScript 7, the native compiler, does the type check (`npm run typecheck`).
typescript-eslint still needs the TypeScript 6.0 API, so the `typescript` package is the 6.0 compatibility build,
pinned by `overrides`. Once typescript-eslint supports 7, the 6.0 package can go.

## Architecture decisions

**Three layers, kept separate.**

```
tests/   → scenarios only: business steps + assertions
src/     → framework: API clients, page objects, fixtures, factories, mocks, routes
config/  → environment loading, validation, global health check
```

Specs contain no selectors, no raw HTTP paths and no hard-coded test data, so a spec reads like the business
scenario it covers. When the UI changes, the page object changes; when an endpoint moves, `src/config/routes.ts`
changes. Specs stay as they are.

**Fixtures instead of `beforeEach`.** Everything a test needs is a typed fixture (`authApi`, `fieldsApi`,
`registeredUser`, `loggedInFieldsPage`, `mockedFieldsPage`…). A test asks for what it needs by name, and Playwright
builds only that and tears it down afterwards. Fixtures are kept in one file per layer (`api`, `ui`, `mocked`);
the UI fixtures extend the API ones, since a logged-in page needs a registered user, and `src/fixtures/index.ts`
merges them with `mergeTests` into the one `test` every spec imports.

**Each test owns its data, which is what makes parallel runs safe.** `registeredUser` registers a fresh user
through the API. Its teardown deletes the user's fields, then the user, and asserts that both worked. Users
created through the UI are deleted by the `cleanupUsers` fixture, even if the test fails halfway. Assertions target
the entities the test created (a unique name or id), never list lengths or "the first row". As a result,
`fullyParallel: true` is on, and leftover data from earlier runs can't affect results.

**UI login via cookies, not the login form.** Only the registration journey goes through the login form.
Other UI tests get a session from `seedUiSession()`, which sets the `rolnopolToken` and `rolnopolIsLogged`
cookies from an API token. That is faster, and a broken login page fails only the login test.

**Mocked tests cannot reach a real backend.** `mockApi(page)` installs a catch-all for `/api/**` before
any specific mock. Any call the test didn't mock is aborted and recorded, and the `mockedFieldsPage` fixture
fails the test in teardown if anything was recorded. Default mocks for the page's other calls live in
`src/mocks/fieldsPageDefaults.ts`, so a test overrides only the endpoint it is about.

**Fail fast on a misconfigured run.** `globalSetup` checks `GET /api/v1/healthcheck` (5 s timeout). If the
app isn't up, the run stops with `Rolnopol not reachable at <url> (<reason>) – start it (see README) or run
with START_APP=true`, instead of every test timing out. If the UI is served from a different address than
the API, its login page is probed as well and must answer 2xx (`Rolnopol UI not reachable at <url> (…) –
check BASE_URL` otherwise). Unit self-tests set `NO_APP=1`, so they never check or start the app.

**Selector priority:** `data-testid` → role/label → id. The fields page has no test ids, so its ids are
kept in `FieldsPage` and nowhere else.

**The framework tests itself.** `tests/unit` checks the env loader, health check, factories (e.g. 200
generated users are all unique) and the mock helper (e.g. an unmocked call is blocked and reported). These
run without the app and gate CI.

## Getting started

Requirements: **Node 22.22.1+** (see `.nvmrc`; lint-staged needs it) and git.

```bash
# 1. This framework
npm ci
npx playwright install chromium

# 2. Rolnopol (once): clones it next to this repo at the commit CI tests against, installs it, creates its .env
npm run app:setup

# 3. Run: Playwright starts Rolnopol for the run and stops it afterwards
npm run test:with-app
```

`app:setup` leaves an existing `../rolnopol` untouched; pass another folder with `npm run app:setup -- <dir>`
and point `APP_DIR` at it. To keep Rolnopol running between runs instead, start it yourself
(`cd ../rolnopol && npm start`, http://localhost:3000) and use `npm test`. `.env.example` lists the
settings; the defaults already point at localhost:3000.

| Script                            | What it does                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `npm run app:setup`               | Clone and install Rolnopol at the pinned commit (once)                         |
| `npm run test:with-app`           | Like `npm test`, but Playwright starts and stops Rolnopol                      |
| `npm test`                        | All projects: unit, api, ui-chromium, mocked                                   |
| `npm run test:api`                | API tests only                                                                 |
| `npm run test:ui`                 | UI journeys in Chromium                                                        |
| `npm run test:mocked`             | Frontend integration on a mocked API (needs the app only for its static files) |
| `npm run test:unit`               | Framework self-tests; skips the health check, so no app needed                 |
| `npm run report`                  | Open the last HTML report                                                      |
| `npm run lint` / `lint:fix`       | ESLint; `lint` also fails on warnings                                          |
| `npm run format` / `format:check` | Prettier                                                                       |
| `npm run typecheck`               | `tsc --noEmit` (TypeScript 7)                                                  |

Useful Playwright flags pass through, e.g. `npm run test:api -- --repeat-each=3 --workers=4`,
`npm run test:ui -- --headed`, `npm test -- --grep @mocked`.

## Project structure

```
.
├─ .claude/skills/             AI-assistant procedures: add-api/ui/mocked-test, review-changes
├─ .github/workflows/e2e.yml   CI: quality gate → sharded e2e → merged HTML report
├─ .husky/                     git hooks: pre-commit (lint-staged), commit-msg (commitlint)
├─ CLAUDE.md                   rules for changing the code (+ src/CLAUDE.md, tests/CLAUDE.md per layer)
├─ config/
│  ├─ env.ts                   loadEnv(): defaults < .env < .env.<TEST_ENV> < shell, validated by zod
│  ├─ health-check.ts          assertEnvironmentReachable(): fail-fast API (+ separate UI) check
│  └─ global-setup.ts          health check, then a warning if the app would rate-limit the run
├─ src/
│  ├─ config/routes.ts         every API path and UI route, defined once
│  ├─ api/                     BaseApiClient (token, envelope, never throws), AuthApi, FieldsApi, StaffApi, models
│  ├─ pages/                   BasePage + Register/Login/Profile/Fields page objects
│  ├─ auth/session.ts          seedUiSession(): cookie-based UI login
│  ├─ data/factories/          buildUser(), buildField(), buildStaffMember(): unique, valid, overridable
│  ├─ data/mocks/              static mock payloads
│  ├─ mocks/                   mockApi() with unmocked-call guard, fields page default mocks
│  └─ fixtures/                api / ui / mocked fixtures; index.ts merges them into the `test` specs import
├─ tests/
│  ├─ api/                     Tests 1–2
│  ├─ ui/                      Tests 3–4
│  ├─ mocked/                  Test 5
│  └─ unit/                    framework self-tests
├─ scripts/setup-app.mjs       npm run app:setup: Rolnopol at the pinned CI commit, installed
├─ playwright.config.ts        projects, reporters, retries, artifacts, optional webServer
├─ .env.example / .env.ci      committed env files (.env and .env.local are gitignored)
└─ eslint.config.mjs, .prettierrc, tsconfig.json, .nvmrc
```

## Test strategy

**What to test first: risk to the farmer.** Rolnopol is large (about 50 API route groups: animals, staff,
finance, marketplace, messaging and more). With five scenarios, the suite covers the path every user depends on
and the core domain object, rather than a little of everything:

- **Account access** (Tests 1 and 3): without registration and login nothing else is reachable.
- **Fields** (Tests 2, 4 and 5): the central farm resource; staff and animals are assigned to fields.

**Which layer for which check.** Each check runs on the cheapest layer that can prove it:

| Layer      | Used for                                                                    | Why                                                                    |
| ---------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| API        | business rules, validation, authorization, the full create→delete lifecycle | fast and stable, so most of the cases live here                        |
| UI         | the two journeys a user actually clicks through, and a refused login        | proves pages and backend work together; kept few because UI is slowest |
| Mocked UI  | page states that are hard to produce on a real backend (server errors)      | exact data, no flakiness, no backend state                             |
| Unit (own) | the framework itself: env loading, factories, mock guard, cleanup           | a broken helper fails here, not as a confusing e2e failure             |

**Negative cases sit next to the happy path**: wrong password, invalid input, missing token, duplicate email. The
registration cases are a table of the rules in Rolnopol's own validators, not guesses; the field cases showed the
fields API has no such rules (a pinned defect).

**Out of scope, deliberately:** the other modules (animals, staff, finance, marketplace, messaging…), cross-browser
runs (Chromium only, see [Assumptions and limitations](#assumptions-and-limitations)), visual regression,
accessibility, performance and security testing.

**What I would add next**, in order:

1. Response contracts: validate API responses against zod schemas, so a changed shape fails even where no assertion
   reads that field.
2. The next domain resources (staff, animals), reusing the same client → fixture → factory → spec pattern.
3. Accessibility checks on the tested pages (`@axe-core/playwright`), and Firefox/WebKit projects.
4. Visual snapshots of the mocked states, where the data is fixed and the screenshots are stable.

## Test catalogue

Five business scenarios, run as **24 test cases**. Three of them are **data-driven**: a typed table of cases, and
one generated test per row, so the report shows each case on its own:

- Test 1: five invalid registrations (bad email, short or missing password, short or HTML displayed name), each
  breaking one rule of a unique factory user, plus a duplicate email.
- Test 2: four invalid fields (negative or zero area, empty or blank name), which pin a known defect (below). Its ownership
  cases use two farmers: one checks that accounts are separate, two pin defects where they are not.
- Test 5: the `list`, `empty` and `error` states of the fields API, plus a save that fails with HTTP 500, which pins a
  known defect (below).

The framework's own self-tests (`tests/unit`) are not counted here.

| #   | Test                                                                                                      | Layer  | Business value                                                                                                       | File                                                            |
| --- | --------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1   | New farmer can register and log in (+ invalid input → 400, duplicate → 409, wrong password → 401)         | API    | Account creation and authentication: the entry point to everything else. Also checks no password leaks in responses. | `tests/api/auth.spec.ts`                                        |
| 2   | Farmer creates, updates and deletes a field (+ no token → 401, another farmer → no access; three defects) | API    | Full lifecycle of the core domain object, and that only its owner can reach it.                                      | `tests/api/fields.spec.ts`, `tests/api/field-ownership.spec.ts` |
| 3   | New farmer registers in the UI, logs in, lands on their profile (+ wrong password → error message)        | UI     | The key first-time user journey, end to end through real pages.                                                      | `tests/ui/registration.spec.ts`, `tests/ui/login.spec.ts`       |
| 4   | Logged-in farmer adds a field in the UI and it is persisted                                               | UI+API | The UI action really reaches the backend (checked through the API, not only on screen).                              | `tests/ui/fields.spec.ts`                                       |
| 5   | Fields page renders the list / empty / error states of the fields API (+ a failed save; two defects)      | Mocked | Frontend behaviour for states that are hard to produce on a real backend (server errors, exact data).                | `tests/mocked/fields.mocked.spec.ts`                            |

### Known application defects

Each defect is pinned the same way: the test asserts the **current** behaviour and carries the defect as an
`issue` annotation, which appears in the HTML report. Once the app is fixed, the assertion fails, which is the signal
to change it to the correct expectation.

**1. The fields page hides a load error (found by Test 5).** On a failed load (HTTP 500), the fields page shows **"No fields found."** instead of an error.
`StaffFieldsMainPage.init()` calls `_renderFieldsPage()` after `_loadFields()` (Rolnopol v1.128.0,
`public/js/pages/staff-fields-main.js:43`), which overwrites the error message, so a farmer is told they have
no fields when the data couldn't be loaded. The `error` case pins the empty state with no error message; once
fixed, it should expect `loadError` visible.

**2. The fields API accepts invalid fields (found by Test 2).** `POST /api/v1/fields` stores the request body as
sent, with no validation (Rolnopol v1.128.0, `services/resource.service.js:175`), so a negative or zero area and an
empty or blank name are all saved with 201. The four input-validation cases pin that 201; once fixed, they should
expect 400 with the app's validation message. `PUT` skips validation in the same way.

**3. Deleting someone else's field wipes its staff assignments (found by Test 2).** The field itself survives, but
`delete()` then calls `cascadeDelete()`, which removes every assignment of that field id without checking the owner
(Rolnopol v1.128.0, `services/resource.service.js`). The API answers 200. Once fixed, the owner's assignment should
still be there.

**4. A farmer can add a field to someone else's account (found by Test 2).** `create()` in the same file lets `userId`
from the request body overwrite the logged-in user's id, so the new field appears in the other farmer's list. `update()`
merges the body in the same way, so a `PUT` can move a field to another account. Once fixed, the field should not
appear there.

**5. An error while saving a field stays hidden (found by Test 5).** When `POST /api/v1/fields` fails, the form stays
open and shows no message. The page has two elements with the id `fieldMessage` (Rolnopol v1.128.0,
`public/staff-fields-main.html:594` and `:677`), and the script writes to the first one, which is behind the open form.
Once fixed, the message should appear in the form.

Why not `test.fail()`? It would turn _any_ failure into an expected one, including a page that didn't load
or the unmocked-call guard firing, so the case would stop guarding anything.

## Environments

The environment is chosen with `TEST_ENV` (`local` by default; `ci` and `staging` are also allowed). Values
are merged as **defaults < `.env` < `.env.<TEST_ENV>` < shell environment** and validated before any test runs.

- `TEST_ENV` itself must come from the shell: a `TEST_ENV=` line inside `.env` is ignored, and the run still
  loads `.env.local`.
- Any environment other than `local` must set `BASE_URL` in its own `.env.<TEST_ENV>` or in the shell. The default
  and `.env` point at the local app, so without this a missing `.env.staging` would quietly test localhost; the
  run stops instead with `Invalid test env "staging": BASE_URL must be set in .env.staging or the shell`. Like any
  invalid env, this stops unit runs too (`TEST_ENV=staging npm run test:unit`), although they need no app.
- `.env` is read by **every** run, unit tests included, so an invalid value there (e.g. `BASE_URL` without
  `http://`) stops even `npm run test:unit` with "Invalid test env".

| Variable          | Default                      | Meaning                                                           |
| ----------------- | ---------------------------- | ----------------------------------------------------------------- |
| `BASE_URL`        | `http://localhost:3000`      | Where the UI is served (an origin, no path)                       |
| `API_BASE_URL`    | = `BASE_URL`                 | API host, if different (may include a path)                       |
| `START_APP`       | `false`                      | Let Playwright start Rolnopol (`npm start` in `APP_DIR`)          |
| `APP_DIR`         | `../rolnopol`                | Rolnopol checkout used when `START_APP=true`                      |
| `WORKERS`         | Playwright default (2 on CI) | Worker count                                                      |
| `SYNTHETIC_TOKEN` | `rolnopol-playwright-tests`  | Lifts Rolnopol's API rate limit; must match the app's own setting |

`.env.example` and `.env.ci` are committed; `.env`, `.env.local` (and `.env.*.local`) are gitignored, so secrets never
land in git. **Adding an environment:** add its name to `ENV_NAMES` in `config/env.ts`, create
`.env.<name>`, and run with `TEST_ENV=<name>` (e.g. `npx cross-env TEST_ENV=staging npm test`).

## Reporting

- **list** in the terminal, **HTML** in `playwright-report/` (`npm run report`), **JUnit** in
  `test-results/junit.xml` for CI dashboards; on CI also **GitHub** annotations and **blob** reports for
  shard merging.
- On failure: screenshot and video; on the first retry: a full **trace** (`npx playwright show-trace`).
  CI retries twice and forbids `test.only`.

## CI

`.github/workflows/e2e.yml` runs on every push to `main`, every pull request, and on demand:

1. **quality**: lint, format check, typecheck, unit self-tests
2. **e2e**: 2 shards in parallel. Each checks out Rolnopol at a **pinned commit** (the one this suite was
   written against; another ref can be chosen when starting the workflow by hand), and Playwright starts it
   via `webServer`.
3. **report**: merges the shard blob reports into one HTML report, uploaded as the `playwright-report`
   artifact.
4. **publish-report** (main only, opt-in): publishes that report to GitHub Pages. To turn it on, set
   Settings → Pages → Source to "GitHub Actions" and add the repository variable `PUBLISH_REPORT=true`.

## AI-assisted development

The framework was built with an AI coding assistant (Claude Code), under the same rules a human contributor
would follow. Those rules are committed, so the assistant reads them at the start of every session:

- **`CLAUDE.md`** (with **`src/CLAUDE.md`** and **`tests/CLAUDE.md`** for each layer) holds the engineering
  rules: layer boundaries, TDD, checking app behaviour against the Rolnopol source before asserting it, how
  known app defects are pinned, commit and PR conventions. They read just as well as a contributor guide.
- **`.claude/skills/`** holds step-by-step procedures for adding coverage (`add-api-test`, `add-ui-test`,
  `add-mocked-test`) and a pre-merge review (`review-changes`). The review requires evidence for each claim: it
  runs the quality gate, the affected projects with repeats, and a scan for rule breaks in the added lines.
  Its scripts have a self-test, and the skill has eval cases (`evals/`): deliberately flawed or clean specs it
  must flag or pass. These specs are excluded from lint, typecheck and Prettier.

The assistant prepared every change on a branch with a pull request; each one was reviewed and merged by hand,
and CI gates the result. The assistant is a tool here: the design decisions are explained in
[Architecture decisions](#architecture-decisions) and the code needs no AI to run or maintain.

## Assumptions and limitations

- **Rolnopol keeps data in JSON files** under its `data/` directory, so data accumulates across local runs.
  The suite is built for this (unique data, cleanup, assertions on own entities); CI always starts from a
  fresh checkout.
- **Rate limiting:** Rolnopol allows 100 API requests per 30 s per IP (login and registration have their own
  limit of 1000). It exempts requests that carry its `SYNTHETIC_TOKEN` in an `X-Synthetic-Token` header, so the
  API clients send one. `app:setup` and `test:with-app` configure the token; for a Rolnopol set up any other way,
  add `SYNTHETIC_TOKEN=rolnopol-playwright-tests` to its `.env` and restart it. Until then the run prints a
  warning, and runs close together can get HTTP 429. Requests made by the browser don't carry the token, so
  long `--repeat-each` loops of UI tests still hit the limit. For those, run an unthrottled copy of Rolnopol as
  described in the `add-ui-test` skill (`.claude/skills/add-ui-test/SKILL.md`, "Prove it is stable").
- **Windows line endings:** `.gitattributes` forces LF, which Prettier requires. A Windows clone made before
  `.gitattributes` was added still has CRLF files and fails `format:check`; check them out again with
  `git rm --cached -r . && git reset --hard` (this discards uncommitted changes), or clone again.
- **Fields page selectors use ids**, because the page has no `data-testid` attributes. They are kept in
  `FieldsPage` only. `FieldsPage.goto()` waits for the page's whole init sequence (signalled by the animals
  list), since the page re-renders the field list during loading.
- **Fields are deleted before their user.** Tests 2 and 4 don't delete their fields themselves: the
  `registeredUser` teardown deletes every field the user owns and checks none is left, then deletes the user.
  Rolnopol's own cascade on user delete is not enough: under parallel load about 1 field in 50 outlived its
  owner, and the next user given the same id (Rolnopol reuses ids) inherited it. Overlapping deletes can overwrite each
  other, because `JSONDatabase.update()` reads the data, awaits, and only then writes it back. That is also why assertions
  only target uniquely named entities (`QA-Field-*`, `qa-<timestamp>-<random>@test.local`), never the length
  of a user's list.
- **Chromium only** by default. To add Firefox/WebKit, add projects in `playwright.config.ts`, e.g.
  `{ name: 'ui-firefox', testDir: './tests/ui', use: { ...devices['Desktop Firefox'] } }`, and install the
  browser with `npx playwright install firefox`.
- The suite was written against **Rolnopol v1.128.0** (`224c68d`).
