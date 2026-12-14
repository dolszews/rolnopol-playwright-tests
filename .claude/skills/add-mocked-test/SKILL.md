---
name: add-mocked-test
description: Use when adding frontend integration tests on a mocked Rolnopol API (rendering states such as list, empty, error, edge-case data) for a page in this Playwright framework. Covers discovering every API call the page makes, default mocks, the unmocked-call guard, and handling app defects found this way.
---

# Add a mocked frontend integration test

Rules: `CLAUDE.md`, `src/CLAUDE.md`, `tests/CLAUDE.md`. This is the procedure.

## 1. Discover every API call the page makes

The guard in `mockApi` blocks and records any `/api` call without a mock, so use it as a probe:

1. Add a fixture like `mockedFieldsPage` for the page, in `src/fixtures/mocked.fixtures.ts`: `seedUiSession(context, 'mock-token', baseURL)`, then
   `mockApi(page)` **before** navigating, then teardown `expect(api.unmockedCalls).toEqual([])`, and
   **no default mocks yet**.
2. Write one spec that only opens the page and run it. The teardown failure lists the unmocked calls
   (`GET /api/v1/...`). One run may not show them all: an aborted call (e.g. `authorization`) can stop the
   page before it makes the next one. Mock what you found and run again, until the list stops growing.
3. For each call, get the real response shape with curl and a throwaway user (see the `add-api-test`
   skill). Some endpoints answer **without** the `{ success, data }` envelope; mock those with `api.raw()`.

## 2. Default mocks

- Add every discovered path to `API_ROUTES` in `src/config/routes.ts`.
- Write `src/mocks/<page>PageDefaults.ts` with neutral answers (empty lists, a mock user, `{ flags: {} }`).
- The fixture installs the defaults; tests override only the endpoint they are about (later routes win).

Commit: `feat(config): register routes...`, `feat(mocks): add default mocks for <page>`,
`feat(fixtures): add mocked <page> fixture`.

## 3. The spec

`tests/mocked/<page>.mocked.spec.ts`, its `describe` tagged `{ tag: '@mocked' }`. Prefer one parameterized scenario over
the API states:

```ts
const states = [
  { state: 'list', arrange: (api) => api.json(API_ROUTES.x, data), assert: async (page) => { ... } },
  { state: 'empty', arrange: (api) => api.json(API_ROUTES.x, []), assert: async (page) => { ... } },
  { state: 'error', arrange: (api) => api.error(API_ROUTES.x, 500), assert: async (page) => { ... } },
];
```

- Static payloads go in `src/data/mocks/*.json`. The data is fully controlled, so exact counts are fine here.
  Data a test generates (e.g. for a form) comes from a factory, wrapped in `recordTestData('<label>', buildX())`.
- Check the app's error handling before writing error expectations. For example, Rolnopol's API service
  throws on 5xx (generic message) but returns the server's message on other 4xx.
- Wait for the page to settle (`goto()` override) before asserting, or you may assert a transient state.

## 4. When the page is wrong

Confirm the defect in the app source (file:line). Then pin the **current** behaviour, attach
`{ annotation: [{ type: 'issue', description: '<defect + file:line>' }] }` to the test, and add it to the
README's "Known application defects" section. Never use `test.fail()`: it would also hide a failing
unmocked-call guard.

## 5. Prove it is stable

```bash
npm run test:mocked -- --repeat-each=3 --workers=4
npm run lint && npm run typecheck && npm run format:check
```

Also check the guard bites: temporarily remove one default mock and watch the test fail with
"unmocked API calls", then restore it. Commit: `test(mocked): cover <page> states`.
