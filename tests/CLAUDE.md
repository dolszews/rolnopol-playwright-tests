# Writing specs (tests/)

A spec reads like the business scenario it covers. Everything technical comes from fixtures.

## Rules

- Import `test`, `expect` from `@src/fixtures`. If a spec needs something new (client, page, data), add a
  fixture in `src/fixtures/` (the file of its layer, see `src/CLAUDE.md`) instead of building it in the spec or in `beforeEach`.
- No selectors, no `page.locator(...)`, no URL paths: use page objects and `API_ROUTES`/`UI_ROUTES`.
- No literal test data: build it with `buildUser()` / `buildField()` (pass overrides if a value matters).
  Expected app messages (e.g. `'Invalid credentials'`) are assertions, so they may stay in the spec.
- Wrap generated data in `recordTestData('field', buildField())` (from `@src/fixtures`), after any invalid values
  are applied: it shows the data in the report. Fixtures do this for the data they create.
- A test with several business steps wraps each in `await test.step('…', async () => { … })`, named in
  business terms; a step can return a value the next one needs. One-step tests need none.
- Tag every test with its layer through the `tag` option, once per file on the `describe`:
  `test.describe('Fields API', { tag: '@api' }, …)` (`@api`, `@ui`, `@mocked`). Not in the title: the tag option
  shows as a label in the report, and `--grep @api` still selects it.
- Every entity a test creates must be removed:
  - API users come from `registeredUser` (deleted in teardown).
  - Users created another way (UI, direct `authApi.register`) are passed to `cleanupUsers.track(user)`
    **right after** `buildUser()`, before any assertion can fail. Once the test has the user's token,
    call `track(user, token)` again: cleanup then deletes with it and skips a rate-limited login. Track
    the **latest** token: Rolnopol keeps one token per user, so any later login invalidates earlier ones.
    Cleanup treats login 401 and 400 "Validation failed" as "never created"; anything else that blocks the
    delete fails the test, after every tracked user has been tried.
  - Fields owned by `registeredUser` need no cleanup in the test: its teardown deletes all of them
    (`deleteOwnFields`) and checks none is left, before deleting the user. Don't rely on Rolnopol's cascade
    on user delete: under parallel load it sometimes leaves a field behind. A test that needs another
    resource (staff, animals) gets it from a fixture that removes it and checks it is gone, like `staffMember`.
  - Checks between accounts use `otherUser` / `otherFieldsApi`, a second farmer with the same teardown.
- Assert on what the test created (unique name/id), never on list length or position. Exception: mocked
  tests, where the data is fully controlled.
- No `waitForTimeout`, no `force: true`, no `test.only` (lint and CI forbid them). Wait with web-first
  assertions (`await expect(locator).toBeVisible()`).
- No `test.fail()` for known app bugs: pin the current behaviour and add an `issue` annotation.

## Folders and projects

| Folder    | Project       | Needs the app             |
| --------- | ------------- | ------------------------- |
| `api/`    | `api`         | yes                       |
| `ui/`     | `ui-chromium` | yes                       |
| `mocked/` | `mocked`      | static files only         |
| `unit/`   | `unit`        | no (framework self-tests) |

`unit/` tests the framework itself (env loader, factories, mock helper, health check). Change those
tests first whenever you change the matching `src/` or `config/` code.

## Mocked specs

- Use the `mockedFieldsPage` fixture (or a similar one for a new page). It seeds a fake session, installs
  neutral defaults for every call the page makes on load, and **fails the test if any `/api` call was left
  unmocked**.
- Override only the endpoint the case is about: `api.json(path, data)`, `api.error(path, status, msg)`,
  `api.raw(path, body)` (for endpoints that answer without the `{ success, data }` envelope).
  A bare path answers every method; for writes, key the mock by method (``api.json(`POST ${API_ROUTES.fields}`, …)``)
  so a GET on the same path still has to be mocked on its own.
- When the visible result can't prove which response the page got (e.g. an error the app hides), assert
  `api.servedCalls` (`"<METHOD> <path> <status>"`).
- Parameterized cases put their expectations in an `assert` callback (ESLint knows `assert` counts as an
  assertion).
