# Rolnopol – Playwright test framework

[![tests](https://github.com/dolszews/rolnopol-playwright-tests/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/dolszews/rolnopol-playwright-tests/actions/workflows/e2e.yml)

Test automation framework for [Rolnopol](https://github.com/jaktestowac/rolnopol), built from scratch with
**Playwright + TypeScript**. It covers the app's API, its UI user journeys and frontend integration on a
mocked API, and runs the same way locally and in GitHub Actions.

**[Latest test report](https://dolszews.github.io/rolnopol-playwright-tests/)**: the HTML report of the last run on
`main`, no installation needed.

**Found along the way:** five application defects, each pinned by a test and documented in
[Known application defects](#known-application-defects). The two most serious cross account borders: a farmer can
add a field to someone else's account, and deleting someone else's field wipes its staff assignments.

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

**Why two TypeScript packages:** TypeScript 7 does the type check, but typescript-eslint still needs the 6.0 API, so
the `typescript` package stays on 6.0 until it supports 7.

## Architecture decisions

**Three layers, kept separate.**

```
tests/   → scenarios only: business steps + assertions
src/     → framework: API clients, page objects, fixtures, factories, mocks, routes
config/  → environment loading, validation, global health check
```

Specs contain no selectors, no raw HTTP paths and no hard-coded test data, so a spec reads like the business
scenario it covers. When the UI or an endpoint changes, only the page object or `src/config/routes.ts` changes.

**Fixtures instead of `beforeEach`.** Everything a test needs is a typed fixture (`fieldsApi`, `registeredUser`,
`loggedInFieldsPage`, `mockedFieldsPage`…). Playwright builds only what the test asks for and tears it down
afterwards. There is one fixture file per layer, merged in `src/fixtures/index.ts` into the one `test` every spec
imports.

**Each test owns its data, which is what makes parallel runs safe.** `registeredUser` registers a fresh user through
the API; its teardown deletes the user's fields, then the user, and asserts that both worked. Users created through
the UI are deleted by `cleanupUsers`, even if the test fails halfway. Assertions target the entities the test created,
never list lengths or "the first row", so leftover data can't affect results.

**UI login via cookies, not the login form.** Only the registration and login tests use the form. The others get a
session from `seedUiSession()`, which sets the app's cookies from an API token. That is faster, and a broken login
page fails only the tests about it.

**Mocked tests cannot reach a real backend.** `mockApi(page)` installs a catch-all for `/api/**`: any call the test
didn't mock is aborted and recorded, and the fixture then fails the test in teardown. Default mocks cover the page's
other calls, so a test overrides only the endpoint it is about.

**Fail fast on a misconfigured run.** Global setup checks that the app answers (5 s timeout). If it doesn't, the run
stops with one clear message instead of every test timing out.

**Selector priority:** `data-testid` → role/label → id. The fields page has no test ids, so its ids are kept in
`FieldsPage` and nowhere else.

**The framework tests itself.** `tests/unit` checks the env loader, health check, factories and the mock guard. These
tests run without the app and gate CI.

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

To keep Rolnopol running between runs, start it yourself (`cd ../rolnopol && npm start`, http://localhost:3000) and use
`npm test`. `app:setup` leaves an existing `../rolnopol` untouched; for another folder, use
`npm run app:setup -- <dir>` and set `APP_DIR` to it.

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
├─ config/                     env loading and validation, health check, global setup
├─ src/
│  ├─ config/routes.ts         every API path and UI route, defined once
│  ├─ api/                     BaseApiClient, AuthApi, FieldsApi, StaffApi, response models
│  ├─ pages/                   BasePage + Register/Login/Profile/Fields page objects
│  ├─ auth/session.ts          seedUiSession(): cookie-based UI login
│  ├─ data/                    factories (unique, valid, overridable) and static mock payloads
│  ├─ mocks/                   mockApi() with unmocked-call guard, fields page default mocks
│  └─ fixtures/                api / ui / mocked fixtures, merged into one `test`
├─ tests/
│  ├─ api/                     Tests 1–2
│  ├─ ui/                      Tests 3–4
│  ├─ mocked/                  Test 5
│  └─ unit/                    framework self-tests
├─ scripts/setup-app.mjs       npm run app:setup: Rolnopol at the pinned CI commit, installed
├─ scripts/start-app.mjs       how Playwright starts Rolnopol for test:with-app and CI
├─ playwright.config.ts        projects, reporters, retries, artifacts, optional webServer
├─ .env.example / .env.ci      committed env files (.env and .env.local are gitignored)
└─ eslint.config.mjs, .prettierrc, tsconfig.json, .nvmrc
```

## Test strategy

**What to test first: risk to the farmer.** Rolnopol is large (about 50 API route groups). With five scenarios, the
suite covers the path every user depends on and the core domain object, rather than a little of everything:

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
registration cases follow the rules in Rolnopol's own validators, not guesses.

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

Five business scenarios, run as **29 test cases** (the framework's own self-tests are not counted). Invalid
registrations, invalid fields, requests without a token and page states are **data-driven**: a typed table of cases and
one generated test per row, so the report shows each case on its own.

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

Line numbers refer to Rolnopol v1.128.0.

**1. The fields page hides a load error (Test 5).** When loading fails (HTTP 500), the page shows "No fields found.",
so a farmer is told they have no fields. `init()` renders the list after the failed load and overwrites the error
message (`public/js/pages/staff-fields-main.js:43`). Expected: the load error is visible.

**2. The fields API accepts invalid fields (Test 2).** `POST /api/v1/fields` stores the body without validation
(`services/resource.service.js:175`), so a negative or zero area and an empty or blank name are saved with 201. `PUT`
skips validation too and saves a negative area. Expected: 400 with a validation message.

**3. Deleting someone else's field wipes its staff assignments (Test 2).** The field survives, but `cascadeDelete()` in
`services/resource.service.js` removes its assignments without checking the owner, and the API answers 200. Expected:
the owner's assignment is still there.

**4. A farmer can add a field to someone else's account (Test 2).** `create()` in the same file lets `userId` from the
request body overwrite the logged-in user's id. `update()` merges the body in the same way, so a `PUT` moves a field
to another account. Expected: the field does not appear in the other farmer's list.

**5. An error while saving a field stays hidden (Test 5).** When the save fails, the form stays open and shows no
message. Two elements share the id `fieldMessage` (`public/staff-fields-main.html:594` and `:677`), and the script
writes to the one behind the form. Expected: the message appears in the form.

Why not `test.fail()`? It would turn _any_ failure into an expected one, including a page that didn't load
or the unmocked-call guard firing, so the case would stop guarding anything.

## Environments

`TEST_ENV` picks the environment: `local` (default), `ci` or `staging`. **`staging` is only an example** of how another
environment plugs in: this project has no staging server, and no `.env.staging` is committed.

Values are merged as **defaults < `.env` < `.env.<TEST_ENV>` < shell** and validated before any test runs, unit tests
included. Set `TEST_ENV` itself in the shell; a line in `.env` is ignored. Any environment other than `local` must set
its own `BASE_URL`, so a missing env file stops the run instead of quietly testing localhost.

| Variable          | Default                      | Meaning                                                           |
| ----------------- | ---------------------------- | ----------------------------------------------------------------- |
| `BASE_URL`        | `http://localhost:3000`      | Where the UI is served (an origin, no path)                       |
| `API_BASE_URL`    | = `BASE_URL`                 | API host, if different (may include a path)                       |
| `START_APP`       | `false`                      | Let Playwright start Rolnopol (`npm start` in `APP_DIR`)          |
| `APP_DIR`         | `../rolnopol`                | Rolnopol checkout used when `START_APP=true`                      |
| `WORKERS`         | Playwright default (2 on CI) | Worker count                                                      |
| `SYNTHETIC_TOKEN` | `rolnopol-playwright-tests`  | Lifts Rolnopol's API rate limit; must match the app's own setting |

Only `.env.example` and `.env.ci` are committed; other env files are gitignored, so secrets never land in git.
**Adding an environment:** add its name to `ENV_NAMES` in `config/env.ts`, create `.env.<name>`, and run with
`npx cross-env TEST_ENV=<name> npm test`.

## Reporting

- **list** in the terminal, **HTML** in `playwright-report/` (`npm run report`), **JUnit** in
  `test-results/junit.xml` for CI dashboards; on CI also **GitHub** annotations and **blob** reports for
  shard merging.
- **Generated test data** is shown on each test as a `test data` annotation, so a failure with random data can be
  understood from the report. The annotation gives only the length of a password, and no tokens.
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
4. **publish-report** (main only): publishes that report to
   [GitHub Pages](https://dolszews.github.io/rolnopol-playwright-tests/), also when tests fail. In a fork it is off
   until you set Settings → Pages → Source to "GitHub Actions" and add the repository variable `PUBLISH_REPORT=true`.

## AI-assisted development

The framework was built with an AI coding assistant (Claude Code), under the same rules a human contributor would
follow. Those rules are committed:

- **`CLAUDE.md`** (plus `src/CLAUDE.md` and `tests/CLAUDE.md`) holds the engineering rules: layer boundaries, TDD,
  checking app behaviour against the Rolnopol source, pinning defects, commit and PR conventions.
- **`.claude/skills/`** holds step-by-step procedures for adding coverage (`add-api-test`, `add-ui-test`,
  `add-mocked-test`) and a pre-merge review that requires evidence for each claim (`review-changes`).

The assistant prepared every change on a branch, and I merged each pull request myself. Every one since PR #9, which
added CI, passed it first, and most later ones were also checked with the `review-changes` skill. The code needs no AI to
run or maintain.

## Assumptions and limitations

- **Rolnopol keeps data in JSON files**, so data accumulates across local runs. The suite is built for this (unique
  data, cleanup, assertions on own entities); CI always starts from a fresh checkout.
- **Rate limiting:** Rolnopol allows 100 API requests per 30 s per IP, and exempts requests that carry its
  `SYNTHETIC_TOKEN`, so the API clients send one. `app:setup` and `test:with-app` configure it; for a Rolnopol set up
  any other way, add `SYNTHETIC_TOKEN=rolnopol-playwright-tests` to its `.env` and restart it. Without it the run
  prints a warning, and runs close together can get HTTP 429. Browser requests don't carry the token, so long
  `--repeat-each` loops of UI tests can still hit the limit: run those on an unthrottled copy of Rolnopol (see
  "Prove it is stable" in `.claude/skills/add-ui-test/SKILL.md`).
- **Fields are deleted before their user.** Rolnopol's own cascade can miss fields under parallel load, because
  overlapping writes to its JSON files overwrite each other. It also reuses user ids, so a new user could inherit a
  leftover field.
- **Windows:** `.gitattributes` forces LF line endings, which Prettier requires. If `format:check` fails on an old
  clone, clone again.
- **Chromium only** for now; other browsers need a project in `playwright.config.ts` and
  `npx playwright install <browser>`.
- The suite was written against **Rolnopol v1.128.0** (`224c68d`), the commit CI pins.
