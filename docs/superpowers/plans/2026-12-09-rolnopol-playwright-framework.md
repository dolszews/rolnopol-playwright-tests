# Rolnopol Playwright Test Framework Implementation Plan

> **Status: executed 2026-12-09.** Every task below was implemented as written, except where the [Execution notes](#execution-notes) at the end record a deviation and why. Each task became one branch and one pull request.

**Goal:** Build from scratch a TypeScript + Playwright test framework for the Rolnopol app (https://github.com/jaktestowac/rolnopol) with 5 business tests (API, UI, mocked-frontend), ready to run locally and in CI, delivered as a public repo with a readable commit history.

**Architecture:** Three layers, kept separate: `config/` (environment loading + validation), `src/` (reusable framework code: API clients, Page Objects, fixtures, test-data factories, mock helpers) and `tests/` (specs only: no selectors, no raw HTTP, no hard-coded data). Specs get everything through custom Playwright fixtures, so a spec reads like a business scenario. Each test creates its own user via a factory and deletes it afterwards, which makes `fullyParallel` safe.

**Tech Stack:** Node 22 LTS, TypeScript (strict; TypeScript 7 for the type check via `typescript-7`, the 6.0 compatibility build for typescript-eslint), `@playwright/test`, `@faker-js/faker`, `dotenv` + `zod` (env validation), ESLint 9 flat config (`typescript-eslint`, `eslint-plugin-playwright`), Prettier, `cross-env`, GitHub Actions.

**Spec:** `project-task.md` (repo root). Executors read both.

## Global Constraints

- Test framework: **Playwright** (`@playwright/test`), language TypeScript with `"strict": true`.
- Exactly **5 business tests** (Tests 1–5 in Tasks 5–8), covering UI user paths, API, and frontend integration on mocks. Negative variants and framework self-tests (`tests/unit`) are extras.
- Required tooling: ESLint (static analysis), Prettier (formatting), `tsconfig.json`, `package-lock.json` committed, env config through `.env.*` files.
- Layer rule: files under `tests/` never contain selectors, raw HTTP paths or literal test data. Those belong in `src/`.
- Every API path and UI route string is defined once, in `src/config/routes.ts`.
- No secrets in git: `.env.local` is gitignored, and only `.env.example` and `.env.ci` are committed.
- Must run on Windows and Linux: npm scripts use `cross-env`, with no bash-only syntax.
- Node `>=22` (Rolnopol requires 22+).
- Commits follow Conventional Commits (`feat:`, `test:`, `chore:`, `ci:`, `docs:`), one per step marked "Commit".
- Bonus items from the spec, to be delivered: parallel execution (`fullyParallel`, CI sharding), data mocking (`page.route`), test-data management (factories + per-test isolation + cleanup).

## Rolnopol facts (verified against source, commit at clone time, v1.128.0)

| Fact | Value |
|---|---|
| Start | `npm install && npm start` in the app dir; port `3000` (env `PORT`); Node 22+ |
| Health | `GET /api/v1/healthcheck` |
| Response envelope | `{ success: boolean, timestamp, data?, error?, meta? }` |
| Register | `POST /api/v1/register` `{ email, displayedName, password }` → `201`, `data: { user, token, expiration, loginTime }`; duplicate email → error ("User with this email already exists") |
| Login | `POST /api/v1/login` `{ email, password }` → `200`, `data.token`; wrong credentials → `401`, `success:false`, `error: "Invalid credentials"`; `202` = 2FA required (unused) |
| API auth | header `token: <t>` **or** `Authorization: Bearer <t>` (or the `rolnopolToken` cookie) |
| UI session | cookies `rolnopolToken` (value `encodeURIComponent(token)`) **and** `rolnopolIsLogged=true`; the UI checks both client-side |
| Delete own user | `DELETE /api/v1/users/profile` (authenticated); `GET /api/v1/users/profile` returns the profile |
| Fields API | `GET /api/v1/fields` (`data: Field[]`), `POST /api/v1/fields` → `201`, `PUT /api/v1/fields/:id` → `200`, `DELETE /api/v1/fields/:id` → `200`; **no `GET /fields/:id`**; unauthenticated → `401` |
| Field shape | `{ id, name, area, districtName?, ... }` |
| Validation | `displayedName` 3–20 chars; password min length 3 in the form, the server validator also has an 8-char rule (generate ≥12 chars with letters + digits) |
| UI pages | `/register.html`, `/login.html` (after login → `/profile.html`), fields: `/staff-fields-main.html` |
| Selectors | login/register: `data-testid` (`email-input`, `password-input`, `display-name-input`, `register-submit-btn`, `login-submit-btn`, `register-message`, `login-message`). Fields page: ids only (`#openAddFieldModal`, `#addFieldForm`, `#fieldName`, `#fieldArea`, `#fieldsList`, `#fieldsStats`), with labels "Field Name" and "Area (ha)" |
| UI list states | empty → `<li>No fields found.</li>`; API error → `<li>{error}</li>` or "Error loading fields." |
| Rate limit | auth endpoints have an express-rate-limit (max ≈1000/window); high-parallel repeat runs could hit it |
| Persistence | JSON files under the app's `data/` dir; data accumulates across local runs |

## Review Focus

1. **App not running or wrong `BASE_URL`**: the run should fail in seconds with "Rolnopol not reachable at <url>", not after 30 s of timeouts. Pinned by `config/global-setup.ts` (Task 3) and `tests/unit/env.spec.ts` (invalid URL rejected).
2. **Parallel workers colliding on shared data** (same email): each test gets unique data. Pinned by `tests/unit/factories.spec.ts` ("generates 200 unique users").
3. **Fresh clone with no `.env` file**: `npm test` falls back to `local` defaults instead of crashing. Pinned by `tests/unit/env.spec.ts`.
4. **Mocked tests silently hitting the real backend**: the fields page fires several API calls (fields, fields/assign, staff…), and any one left unmocked leaks to a real server. The mock helper must fail the test on an unmocked `/api/` call. Pinned by `tests/unit/mock-api.spec.ts` (Task 4).
5. **Leftover data from previous runs** (the persistent JSON DB): assertions target entities the test created (unique name/id), never list lengths or "first row". Users are deleted in fixture teardown. Pinned by the Task 6/7 assertions and the `registeredUser` teardown in Task 5.

---

## File Structure

```
.
├─ .github/workflows/e2e.yml          # CI: quality gate + sharded e2e + report artifacts
├─ config/
│  ├─ env.ts                          # loadEnv(): .env.<TEST_ENV> + zod validation
│  └─ global-setup.ts                 # health check of Rolnopol before tests
├─ .env.example / .env.ci             # committed; .env.local gitignored
├─ src/
│  ├─ config/routes.ts                # API_ROUTES + UI_ROUTES
│  ├─ api/
│  │  ├─ BaseApiClient.ts             # APIRequestContext wrapper, token header, envelope parsing
│  │  ├─ AuthApi.ts                   # register / login / deleteProfile
│  │  ├─ FieldsApi.ts                 # list / create / update / remove
│  │  └─ models.ts                    # ApiEnvelope<T>, NewUser, User, NewField, Field
│  ├─ pages/
│  │  ├─ BasePage.ts
│  │  ├─ RegisterPage.ts / LoginPage.ts / ProfilePage.ts / FieldsPage.ts
│  ├─ data/
│  │  ├─ factories/user.factory.ts
│  │  ├─ factories/field.factory.ts
│  │  └─ mocks/fields-list.json
│  ├─ mocks/mockApi.ts                # page.route helpers + unmocked-call guard
│  ├─ auth/session.ts                 # seedUiSession(context, token)
│  └─ fixtures/index.ts               # extended `test` / `expect`
├─ tests/
│  ├─ unit/                           # framework self-tests (no app needed)
│  ├─ api/                            # Tests 1–2
│  ├─ ui/                             # Tests 3–4
│  └─ mocked/                         # Test 5
├─ playwright.config.ts
├─ eslint.config.mjs / .prettierrc / tsconfig.json / .nvmrc / package.json
└─ README.md
```

---

### Task 1: Project scaffold, tooling and quality gates

**Files:**
- Create: `package.json`, `tsconfig.json`, `eslint.config.mjs`, `.prettierrc`, `.prettierignore`, `.gitignore`, `.nvmrc`, `.editorconfig`, `playwright.config.ts` (minimal), `tests/unit/smoke.spec.ts`

**Interfaces:**
- Produces: npm scripts `test`, `test:api`, `test:ui`, `test:mocked`, `test:unit`, `lint`, `lint:fix`, `format`, `format:check`, `typecheck`, `report`. Each `test:*` runs `playwright test --project=<name>`.
- Produces: Playwright project names `unit`, `api`, `ui-chromium`, `mocked` (testDirs `tests/unit`, `tests/api`, `tests/ui`, `tests/mocked`).

- [x] **Step 1:** `git init -b main` and commit `project-task.md` alone (`chore: add task description`).
- [x] **Step 2:** `npm init -y`, then install dev deps: `@playwright/test typescript @types/node @faker-js/faker dotenv zod cross-env eslint typescript-eslint eslint-plugin-playwright eslint-config-prettier prettier`. Run `npx playwright install chromium`. `.nvmrc` = `22`, `"engines": { "node": ">=22" }`.
- [x] **Step 3:** `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `target ES2022`, `module`/`moduleResolution` `NodeNext` or `Bundler`, `noEmit`, path aliases `@src/*` and `@config/*`.
- [x] **Step 4:** `eslint.config.mjs`: `typescript-eslint` `recommendedTypeChecked`, `eslint-plugin-playwright` `flat/recommended` on `tests/**`, `eslint-config-prettier` last. Rules: `playwright/no-wait-for-timeout: error`, `playwright/no-force-option: error`, `@typescript-eslint/no-floating-promises: error`.
- [x] **Step 5: Write the smoke self-test** `tests/unit/smoke.spec.ts`: `test('toolchain runs TypeScript specs', () => expect(1 + 1).toBe(2))`.
- [x] **Step 6:** Minimal `playwright.config.ts` with only the `unit` project. Run `npm run test:unit`. Expected: 1 passed.
- [x] **Step 7:** Run `npm run lint && npm run format:check && npm run typecheck`. Expected: all exit 0.
- [x] **Step 8: Commit** `chore: scaffold TypeScript Playwright project with lint, format and typecheck`

---

### Task 2: Routes and API models

**Files:**
- Create: `src/config/routes.ts`, `src/api/models.ts`

**Interfaces:**
- Produces in `routes.ts` (all `as const`):
  - `API_ROUTES = { health: '/api/v1/healthcheck', register: '/api/v1/register', login: '/api/v1/login', profile: '/api/v1/users/profile', fields: '/api/v1/fields', field: (id: string | number) => \`/api/v1/fields/${id}\`, fieldsAssign: '/api/v1/fields/assign' }`
  - `UI_ROUTES = { register: '/register.html', login: '/login.html', profile: '/profile.html', fields: '/staff-fields-main.html' }`
- Produces in `models.ts`:
  `ApiEnvelope<T> = { success: boolean; timestamp: string; data?: T; error?: string }`,
  `NewUser = { email: string; displayedName: string; password: string }`,
  `User = { id: number | string; email: string; displayedName: string }`,
  `AuthData = { user: User; token: string; expiration?: string; loginTime?: string }`,
  `NewField = { name: string; area: number }`, `Field = NewField & { id: number | string }`.

- [x] **Step 1:** Clone Rolnopol next to this repo (`../rolnopol`), run `npm install && npm start`, and open `http://localhost:3000/swagger.html`. Spot-check 3 rows of the "Rolnopol facts" table (register 201, fields list shape, cookie names). Correct the table if anything differs.
- [x] **Step 2:** Write both files. `npm run typecheck`. Expected: exit 0.
- [x] **Step 3: Commit** `feat: centralize Rolnopol routes and API models`

---

### Task 3: Environment configuration, global setup and reporting

**Files:**
- Create: `config/env.ts`, `config/global-setup.ts`, `.env.example`, `.env.ci`, `tests/unit/env.spec.ts`
- Modify: `playwright.config.ts`

**Interfaces:**
- Produces: `loadEnv(name?: string, dir?: string): Env` (pure) and `export const env: Env` (from `process.env.TEST_ENV ?? 'local'`).
  `Env = { TEST_ENV: 'local' | 'ci' | 'staging'; BASE_URL: string; API_BASE_URL: string /* defaults to BASE_URL */; START_APP: boolean; APP_DIR: string /* default '../rolnopol' */; WORKERS?: number }`. Default `BASE_URL` is `http://localhost:3000`.

- [x] **Step 1: Write the failing tests** `tests/unit/env.spec.ts`:

```ts
test('falls back to local defaults when no env file', () => {
  const e = loadEnv('local', emptyTmpDir);
  expect(e.BASE_URL).toBe('http://localhost:3000');
  expect(e.API_BASE_URL).toBe(e.BASE_URL);
  expect(e.START_APP).toBe(false);
});
test('reads values from .env.<name>', () => {
  expect(loadEnv('staging', dirWithStagingFile).BASE_URL).toBe('https://staging.example.com');
});
test('rejects an invalid BASE_URL with a readable message', () => {
  expect(() => loadEnv('broken', dirWithBadUrl)).toThrow(/BASE_URL/);
});
test('process.env overrides file values', () => { /* set process.env.BASE_URL, expect it wins, restore */ });
```

- [x] **Step 2:** Run `npm run test:unit`. Expected: FAIL (module not found).
- [x] **Step 3:** Implement `loadEnv`. Parse the file with `dotenv.parse` (don't mutate `process.env`), merge as `{ ...defaults, ...file, ...process.env-subset }`, and validate with zod (`z.coerce.boolean`/`z.coerce.number`). A zod error becomes `Error('Invalid test env "<name>": BASE_URL – Invalid url')`.
- [x] **Step 4:** Run `npm run test:unit`. Expected: 4 new tests pass.
- [x] **Step 5:** `config/global-setup.ts`: GET `env.API_BASE_URL + API_ROUTES.health` with a 5 s timeout. On a network error or non-2xx, throw `Rolnopol not reachable at <url> – start it (see README) or run with START_APP=true`. Skip it when the run includes only the `unit` project (check `config.projects` against `process.argv`, or set `SKIP_HEALTHCHECK=1` in the `test:unit` script. The second is simpler, so prefer it).
- [x] **Step 6:** Complete `playwright.config.ts`:
  - `fullyParallel: true`, `forbidOnly: !!process.env.CI`, `retries: CI ? 2 : 0`, `workers: env.WORKERS ?? (CI ? 2 : undefined)`
  - reporters: `list`, `html` (`open: 'never'`), `junit` → `test-results/junit.xml`; on CI also `github` and `blob` (for shard merge)
  - `use`: `baseURL: env.BASE_URL`, `testIdAttribute: 'data-testid'`, `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`
  - `webServer` only when `env.START_APP`: `{ command: 'npm start', cwd: env.APP_DIR, url: env.BASE_URL + API_ROUTES.health, reuseExistingServer: !CI, timeout: 120_000 }`
  - projects: `unit`, `api` (no browser), `ui-chromium` and `mocked` (`devices['Desktop Chrome']`)
- [x] **Step 7:** With the app stopped, `npm run test:api`. Expected: fails within seconds with the "not reachable" message. With the app started, expected: "No tests found".
- [x] **Step 8: Commit** `feat: add validated multi-environment config, health check and reporters`

---

### Task 4: Test data factories and the mock-API helper

**Files:**
- Create: `src/data/factories/user.factory.ts`, `src/data/factories/field.factory.ts`, `src/mocks/mockApi.ts`, `tests/unit/factories.spec.ts`, `tests/unit/mock-api.spec.ts`

**Interfaces:**
- Produces: `buildUser(overrides?: Partial<NewUser>): NewUser`. Email `qa-${Date.now()}-${faker.string.alphanumeric(8).toLowerCase()}@test.local`, `displayedName` 3–20 chars (e.g. `QA ${faker.person.firstName()}`, truncated to 20), password 12 chars mixing letters and digits.
- Produces: `buildField(overrides?: Partial<NewField>): NewField`. Name `QA-Field-${faker.string.alphanumeric(8)}`, area an integer 1–500.
- Produces: `mockApi(page: Page): Promise<MockApi>` where
  `MockApi = { json(path: string, body: unknown, status?: number): Promise<void>; error(path: string, status: number, message?: string): Promise<void>; readonly unmockedCalls: string[] }`.
  It installs a catch-all `**/api/**` route first. Because Playwright matches routes last-registered-first, specific mocks added later win. The catch-all records `"<METHOD> <path>"` into `unmockedCalls` and aborts. `json`/`error` wrap bodies in the Rolnopol envelope (`{ success, timestamp, data | error }`).

- [x] **Step 1: Write the failing tests** `tests/unit/factories.spec.ts`:

```ts
test('generates 200 unique users', () => {
  expect(new Set(Array.from({ length: 200 }, () => buildUser().email)).size).toBe(200);
});
test('displayedName respects the 3–20 char rule', () => {
  for (let i = 0; i < 50; i++) {
    const { length } = buildUser().displayedName;
    expect(length).toBeGreaterThanOrEqual(3);
    expect(length).toBeLessThanOrEqual(20);
  }
});
test('overrides win over generated values', () => {
  expect(buildUser({ email: 'x@y.z' }).email).toBe('x@y.z');
});
```

  `tests/unit/mock-api.spec.ts` (uses `page.goto('about:blank')` plus `page.evaluate(fetch)` against a fake origin such as `http://mock.local`. Give the `unit` project a browser):

```ts
test('serves enveloped JSON for a mocked path', async ({ page }) => {
  const m = await mockApi(page); await m.json('/api/v1/fields', [{ id: 1, name: 'A', area: 2 }]);
  // fetch → expect body.success true and body.data[0].name 'A'; m.unmockedCalls empty
});
test('records an unmocked API call', async ({ page }) => {
  const m = await mockApi(page);
  // fetch /api/v1/staff → rejects; expect(m.unmockedCalls).toEqual(['GET /api/v1/staff'])
});
```

- [x] **Step 2:** Run `npm run test:unit`. Expected: FAIL (modules missing).
- [x] **Step 3:** Implement the factories and `mockApi`.
- [x] **Step 4:** Run `npm run test:unit`. Expected: all pass.
- [x] **Step 5: Commit** `feat: add test data factories and mock-API helper with unmocked-call guard`

---

### Task 5: API layer + fixtures + Test 1 (API: register & log in)

**Files:**
- Create: `src/api/BaseApiClient.ts`, `src/api/AuthApi.ts`, `src/fixtures/index.ts`, `tests/api/auth.spec.ts`

**Interfaces:**
- Consumes: `API_ROUTES`, models, `env`, `buildUser`.
- Produces:
  - `ApiResponse<T> = { status: number; body: ApiEnvelope<T> }`
  - `class BaseApiClient { constructor(request: APIRequestContext, token?: string); protected send<T>(method, path, body?): Promise<ApiResponse<T>> }`. It sends the header `token` when set, prefixes `env.API_BASE_URL`, and never throws on non-2xx.
  - `class AuthApi extends BaseApiClient { register(u: NewUser): Promise<ApiResponse<AuthData>>; login(email: string, password: string): Promise<ApiResponse<AuthData>>; deleteProfile(token: string): Promise<ApiResponse<unknown>> }`
  - Fixtures (export `test`, `expect` from `src/fixtures/index.ts`): `authApi: AuthApi`; `registeredUser: NewUser & { token: string; id: User['id'] }` (registers via API, asserts 201 inside the fixture, and in teardown calls `deleteProfile(token)`); `apiToken: string` (= `registeredUser.token`).

- [x] **Step 1: Write the test** `tests/api/auth.spec.ts`. **Test 1** plus a negative case:

```ts
test('new farmer can register and log in @api', async ({ authApi }) => {
  const user = buildUser();
  const reg = await authApi.register(user);
  expect(reg.status).toBe(201);
  expect(reg.body.data?.user).toMatchObject({ email: user.email, displayedName: user.displayedName });
  expect(reg.body.data?.user).not.toHaveProperty('password');

  const login = await authApi.login(user.email, user.password);
  expect(login.status).toBe(200);
  expect(login.body.success).toBe(true);
  expect(login.body.data?.token).toEqual(expect.any(String));
  await authApi.deleteProfile(login.body.data!.token);
});
test('login with wrong password is rejected @api', async ({ authApi, registeredUser }) => {
  const res = await authApi.login(registeredUser.email, 'Wrong-password-1');
  expect(res.status).toBe(401);
  expect(res.body).toMatchObject({ success: false, error: 'Invalid credentials' });
});
```

- [x] **Step 2:** Run `npm run test:api`. Expected: FAIL (modules missing).
- [x] **Step 3:** Implement `BaseApiClient`, `AuthApi` and the fixtures.
- [x] **Step 4:** Run `npm run test:api` twice in a row (app running). Expected: 2 passed both times.
- [x] **Step 5: Commit** `test(api): add API client layer, fixtures and auth scenarios`

---

### Task 6: Fields API client + Test 2 (API: farmer manages a field)

**Files:**
- Create: `src/api/FieldsApi.ts`, `tests/api/fields.spec.ts`
- Modify: `src/fixtures/index.ts`

**Interfaces:**
- Consumes: `BaseApiClient`, `apiToken`, `buildField`.
- Produces: `class FieldsApi extends BaseApiClient { list(): Promise<ApiResponse<Field[]>>; create(f: NewField): Promise<ApiResponse<Field>>; update(id: Field['id'], patch: Partial<NewField>): Promise<ApiResponse<Field>>; remove(id: Field['id']): Promise<ApiResponse<unknown>>; findByName(name: string): Promise<Field | undefined> }`. Fixtures: `fieldsApi` (with `apiToken`) and `anonymousFieldsApi` (no token).

- [x] **Step 1: Write the test.** **Test 2** plus a negative case:

```ts
test('farmer creates, updates and deletes a field via API @api', async ({ fieldsApi }) => {
  const field = buildField();
  const created = await fieldsApi.create(field);
  expect(created.status).toBe(201);
  expect(created.body.data).toMatchObject(field);
  const id = created.body.data!.id;

  expect(await fieldsApi.findByName(field.name)).toMatchObject({ id, ...field });

  const updated = await fieldsApi.update(id, { area: field.area + 1 });
  expect(updated.status).toBe(200);
  expect((await fieldsApi.findByName(field.name))?.area).toBe(field.area + 1);

  expect((await fieldsApi.remove(id)).status).toBe(200);
  expect(await fieldsApi.findByName(field.name)).toBeUndefined();   // no GET /fields/:id exists
});
test('fields endpoint rejects unauthenticated requests @api', async ({ anonymousFieldsApi }) => {
  const res = await anonymousFieldsApi.list();
  expect(res.status).toBe(401);
  expect(res.body.success).toBe(false);
});
```

  (`area` may come back as a string. If so, normalize it in `FieldsApi` with `Number(area)`, and say so in a code comment.)
- [x] **Step 2:** Run `npm run test:api`. Expected: FAIL.
- [x] **Step 3:** Implement `FieldsApi` and the fixtures.
- [x] **Step 4:** Run `npm run test:api -- --repeat-each=3 --workers=4`. Expected: all pass.
- [x] **Step 5: Commit** `test(api): add fields API client and CRUD + auth scenarios`

---

### Task 7: Page Objects + Tests 3 & 4 (UI journeys)

**Files:**
- Create: `src/pages/BasePage.ts`, `RegisterPage.ts`, `LoginPage.ts`, `ProfilePage.ts`, `FieldsPage.ts`, `src/auth/session.ts`, `tests/ui/registration.spec.ts`, `tests/ui/fields.spec.ts`
- Modify: `src/fixtures/index.ts`

**Interfaces:**
- Consumes: `UI_ROUTES`, `registeredUser`, `apiToken`, `fieldsApi`, `buildUser`, `buildField`.
- Produces:
  - `abstract class BasePage { constructor(readonly page: Page); protected abstract readonly path: string; goto(): Promise<void> }`. Locators are `readonly` fields. Methods express user intent.
  - `RegisterPage.register(u: NewUser)`, `RegisterPage.message: Locator` (`register-message`); `LoginPage.login(email, password)`, `LoginPage.message`; `ProfilePage` (a locator showing the displayed name, using the profile page's testid/role); `FieldsPage.addField(f: NewField)` (click `#openAddFieldModal`, fill by labels "Field Name"/"Area (ha)", submit `#addFieldForm`), `FieldsPage.fieldRow(name: string): Locator` (`#fieldsList li` filtered by `hasText`), `FieldsPage.emptyState` (`#fieldsList` li with text "No fields found."), `FieldsPage.listMessage(text: string)`.
  - `seedUiSession(context: BrowserContext, token: string, baseURL: string): Promise<void>` adds the cookies `rolnopolToken=encodeURIComponent(token)` and `rolnopolIsLogged=true` for the base URL's host.
  - Fixtures: `registerPage`, `loginPage`, `profilePage`, `fieldsPage` (calls `seedUiSession` with `apiToken` first).

- [x] **Step 1: Write the tests.** **Test 3** `tests/ui/registration.spec.ts`:

```ts
test('new farmer registers in the UI, logs in and lands on their profile @ui', async ({ registerPage, loginPage, profilePage, authApi }) => {
  const user = buildUser();
  await registerPage.goto();
  await registerPage.register(user);
  await expect(registerPage.message).toContainText(/success/i);
  await loginPage.goto();                         // skip if register redirects to login itself
  await loginPage.login(user.email, user.password);
  await expect(profilePage.page).toHaveURL(new RegExp(UI_ROUTES.profile));
  await expect(profilePage.displayedName).toContainText(user.displayedName);
  // cleanup: user created through the UI, so delete via API
  const { body } = await authApi.login(user.email, user.password);
  await authApi.deleteProfile(body.data!.token);
});
```

  **Test 4** `tests/ui/fields.spec.ts`, a UI action verified through the API:

```ts
test('logged-in farmer adds a field in the UI and it is persisted @ui', async ({ fieldsPage, fieldsApi }) => {
  const field = buildField();
  await fieldsPage.goto();
  await fieldsPage.addField(field);
  await expect(fieldsPage.fieldRow(field.name)).toBeVisible();
  expect(await fieldsApi.findByName(field.name)).toMatchObject(field);
});
```

- [x] **Step 2:** Run `npm run test:ui`. Expected: FAIL (page objects missing).
- [x] **Step 3:** Implement the page objects, `seedUiSession` and the fixtures. Selector priority: `getByTestId` → `getByRole`/`getByLabel` → id (fields page only, with a short comment saying the page has no testids). No `waitForTimeout`.
- [x] **Step 4:** Run `npm run test:ui -- --repeat-each=3`. Expected: all pass. Temporarily break one assertion, confirm the HTML report shows a screenshot and the trace on retry, then revert.
- [x] **Step 5: Commit** `test(ui): add page objects, cookie-seeded session and UI journey tests`

---

### Task 8: Test 5 (frontend integration on mocks)

**Files:**
- Create: `tests/mocked/fields.mocked.spec.ts`, `src/data/mocks/fields-list.json`
- Modify: `src/fixtures/index.ts`

**Interfaces:**
- Consumes: `mockApi`, `FieldsPage`, `seedUiSession`.
- Produces: fixture `mockedFieldsPage: { page: FieldsPage; api: MockApi }`. It seeds a fake session (`seedUiSession(context, 'mock-token', baseURL)`), creates `mockApi(page)`, and registers default empty mocks (`[]`) for **every other `/api/` call the fields page makes on load**. Find these by opening the page behind the `mockApi` unmocked-call guard and reading `unmockedCalls`, starting with `fields/assign`, `staff`, `animals` and the profile/auth checks. Teardown: `expect(api.unmockedCalls, 'unmocked API calls').toEqual([])`.

- [x] **Step 1: Write the test.** **Test 5** is one scenario ("fields page renders every state of the fields API"), parameterized:

```ts
const cases = [
  { state: 'list',  arrange: (m: MockApi) => m.json(API_ROUTES.fields, fieldsList),
    assert: async (p: FieldsPage) => { for (const f of fieldsList) await expect(p.fieldRow(f.name)).toBeVisible(); } },
  { state: 'empty', arrange: (m: MockApi) => m.json(API_ROUTES.fields, []),
    assert: (p: FieldsPage) => expect(p.emptyState).toBeVisible() },
  { state: 'error', arrange: (m: MockApi) => m.error(API_ROUTES.fields, 500, 'Database unavailable'),
    assert: (p: FieldsPage) => expect(p.listMessage('Database unavailable')).toBeVisible() },
];
for (const c of cases) {
  test(`fields page renders the "${c.state}" state of the fields API @mocked`, async ({ mockedFieldsPage: { page, api } }) => {
    await c.arrange(api);
    await page.goto();
    await c.assert(page);
  });
}
```

  `fields-list.json` holds 3 fields with distinctive names (`Mock-Wheat`, `Mock-Corn`, `Mock-Rapeseed`) and areas summing to a known total. Also assert `#fieldsStats` contains `Fields: 3` and the total area.
- [x] **Step 2:** Run `npm run test:mocked`. Expected: FAIL.
- [x] **Step 3:** Implement the mock JSON and the fixture, and add the `fieldsStats` locator to `FieldsPage`.
- [x] **Step 4:** Run `npm run test:mocked`. Expected: 3 passed, and `unmockedCalls` is empty in every test (only the static HTML/JS comes from the server).
- [x] **Step 5: Commit** `test(mocked): add frontend integration tests on mocked fields API`

---

### Task 9: CI pipeline

**Files:**
- Create: `.github/workflows/e2e.yml`

- [x] **Step 1:** The workflow runs on `push`, `pull_request` and `workflow_dispatch`, with Node from `.nvmrc` and npm caching.
  - Job `quality`: `npm ci`, `lint`, `format:check`, `typecheck`, `test:unit`.
  - Job `e2e` (`needs: quality`, `strategy.matrix.shard: [1, 2]`): checkout, checkout `jaktestowac/rolnopol` to `rolnopol/`, `npm ci` in both, `npx playwright install --with-deps chromium`, then `npx cross-env TEST_ENV=ci START_APP=true APP_DIR=./rolnopol playwright test --shard=${{ matrix.shard }}/2`. Upload `blob-report/` (`if: always()`).
  - Job `report` (`needs: e2e`, `if: always()`): download blobs, run `npx playwright merge-reports --reporter html ./all-blob-reports`, upload `playwright-report/`.
- [x] **Step 2:** Push and confirm the run is green and the merged HTML report artifact opens.
- [x] **Step 3: Commit** `ci: add GitHub Actions pipeline with quality gate and sharded e2e`

---

### Task 10: README and final verification

**Files:**
- Create: `README.md`

- [x] **Step 1:** Write the README with these sections:
  - **Tech stack and why**: Playwright for API, UI and mocks in one runner; TS strict; zod; faker; ESLint and Prettier.
  - **Architecture decisions**: the layers; fixtures over `beforeEach`; a cookie-seeded UI session instead of logging in through the UI each time; per-test users plus teardown cleanup (which enables parallel runs); the unmocked-call guard; one routes file.
  - **Getting started**: Node 22, start Rolnopol (`git clone … ../rolnopol && npm i && npm start`, or `START_APP=true`), `npm ci`, `npx playwright install chromium`, `cp .env.example .env.local`, and every npm script with a one-line description.
  - **Project structure** (the tree above), **Test catalogue** (a table of Tests 1–5: layer, business value, file), **Environments** (the variables table and how to add one), **CI**.
  - **Assumptions and limitations**: the app's persistent JSON DB (data accumulates locally; CI uses a fresh checkout), the auth rate limiter at high parallelism, fields-page selectors relying on ids because the page has no testids, and Chromium only by default (how to add Firefox/WebKit).
- [x] **Step 2: Final verification** from a fresh clone in a temp dir: `npm ci && npx playwright install chromium && npm run lint && npm run typecheck && npm test` (app running). Expected: all green and `npm run report` opens the report.
- [x] **Step 3: Commit** `docs: add README with architecture, setup and test catalogue`

---

## Execution notes

### Process

1. **Plan before code.** This document was written first. It recorded the app facts (checked against the
   Rolnopol source), the interfaces between tasks, and a Review Focus list of the riskiest failure modes, each
   pinned to a test.
2. **One task at a time, test first.** Each task started from its brief. Every behaviour was written as a
   failing test, run to see it fail for the right reason, then implemented and run green. Steps with an
   `Expected:` line were compared against the real output.
3. **Decisions written down.** A progress log recorded every place where the plan and reality disagreed,
   with the decision taken and what it costs if wrong. Those decisions are listed below.
4. **Small commits, one PR per task.** Conventional Commits, several per task (client → fixture → spec), on a
   branch per task. Each PR is stacked on the previous one and described with what changed and how it was
   verified.
5. **Independent final review.** A fresh reviewer that had not written the code reviewed the whole branch
   against the plan, the spec and the Review Focus. Its findings were graded by their effect on users of the
   framework and fixed in one pass, each reproduced first (failing test or forced failure) and verified after.
6. **Final verification from a fresh clone:** install, lint, typecheck, format check and the full suite.
   This found a Windows-only line-ending problem, which was fixed.

### Where the work is

| Plan task                                         | PR  | Branch                   |
| ------------------------------------------------- | --- | ------------------------ |
| 1. Scaffold, tooling, quality gates               | #1  | `chore/scaffold`         |
| 2. Routes and API models                          | #2  | `feat/routes-models`     |
| 3. Environment config, global setup, reporting    | #3  | `feat/env-config`        |
| 4. Factories and mock-API helper                  | #4  | `feat/test-data`         |
| 5. API layer, fixtures, Test 1                    | #5  | `test/api-auth`          |
| 6. Fields API, Test 2                             | #6  | `test/api-fields`        |
| 7. Page objects, Tests 3 and 4                    | #7  | `test/ui-journeys`       |
| 8. Test 5 (mocked frontend integration)           | #8  | `test/mocked-fields`     |
| 9. CI pipeline                                    | #9  | `ci/github-actions`      |
| 10. README and final verification                 | #10 | `docs/readme`            |
| Final review: Important findings                  | #11 | `fix/review-findings`    |
| Layered CLAUDE.md                                 | #12 | `docs/claude-md`         |
| Final review: Minor findings                      | #13 | `fix/minor-findings`     |
| Remaining findings (UI health check, unit runs)   | #14 | `fix/remaining-findings` |
| Project skills for adding coverage                | #15 | `feat/claude-skills`     |
| This plan, with execution notes                   | #16 | `docs/plan`              |
| `review-changes` skill                            | #17 | `feat/review-skill`      |
| Add-field modal race (flaky UI test)              | #18 | `fix/add-field-race`     |
| Post-review cleanups and TypeScript 7             | #20 | `chore/post-review-cleanups` |

### Deviations from the plan

**Setup**

- `main` started with only the task description; all work was done on task branches merged through PRs.
- ESM project (`"type": "module"`), because faker v10 ships only as ESM. `tsconfig` has no `baseUrl` (deprecated
  in TypeScript 6); path aliases are relative.

**Task 2:** checked against the live app: `expiration` is `{ hours }`, not a string, and the envelope also
carries `message`.

**Task 3**

- Booleans are parsed from the literal strings `'true'`/`'false'`, because `z.coerce.boolean()` turns `"false"`
  into `true`. A unit test pins this.
- The health check was pulled out into `config/health-check.ts` with its own unit tests (including a "fails in
  under 6 s" check), so Review Focus 1 is pinned by an automated test, not only by the manual Step 7.
- Unknown `TEST_ENV` names are rejected; adding an environment means extending `ENV_NAMES`.

**Task 4**

- `displayedName` is stripped to the app's character set (`[a-zA-Z0-9 _-]`), because faker names can contain
  apostrophes.
- `mockApi` matches on the URL path (any query string, any method) instead of a glob.

**Task 5:** the `registeredUser` teardown asserts the delete returned 200. `BaseApiClient` turns a non-JSON
answer into an error envelope instead of throwing.

**Task 6:** `area` comes back as a number, so no normalization was needed. Models became `type` aliases so they
work with `toMatchObject`.

**Task 7**

- Registration success is a toast (`role="alert"`, "Registration successful!"), not `register-message`. The
  app redirects to login by itself, and the test waits for that instead of navigating.
- Added a `cleanupUsers` fixture, so users created through the UI are deleted even when the test fails
  halfway.
- Generated passwords also satisfy the app's optional strong-password rule.

**Task 8**

- `#fieldsStats` does not exist on this page (v1.128.0), so the list case asserts the exact row count instead
  (safe because mocked data is fully controlled).
- The page calls nine more endpoints on load, found by running it behind the unmocked-call guard. Defaults
  live in `src/mocks/fieldsPageDefaults.ts`; `mockApi.raw()` was added for the two endpoints that answer
  without the envelope.
- A 5xx makes the app's API service throw, so the page shows the generic "Error loading fields.", not the
  server's message.
- **App defect found:** after a failed load, `StaffFieldsMainPage.init()` re-renders the list
  (`public/js/pages/staff-fields-main.js:43`) and shows "No fields found." instead of the error.
- `FieldsPage.goto()` waits until the page's init sequence ends, so assertions see the final list.

**Task 9:** Rolnopol is pinned in CI to the commit the suite was written against (overridable on manual runs).
Its `.env` is created from its `.env.example`, which uses the mock LLM provider.

**Task 10:** the fresh-clone check found that Windows clones with `core.autocrlf=true` failed
`prettier --check` on every file; `.gitattributes` now forces LF.

### Final review and follow-ups

**Important findings (PR #11)**

- A trailing slash in `BASE_URL` produced `//api/...`, so every API test failed while the health check
  passed. Base URLs are now normalized.
- `test.fail()` on the defect case turned any failure into an expected one, including the unmocked-call
  guard. The case now pins the current behaviour and carries an `issue` annotation.
- Test 1 deleted its user inline, so the user leaked when the test failed. It now uses `cleanupUsers`.

**Minor findings (PRs #13 and #14)**

- Cleanup fails loudly unless the user never existed (401).
- The env tests are hermetic against shell variables.
- A plain `.env` is read as the base layer.
- URL checks match the path exactly.
- Literal values were removed from specs.
- Mocks cover popups (context-level routing), and service workers are blocked in the mocked project.
- The CI token is read-only; the report merge runs only when e2e ran; the Rolnopol ref is defined once.
- The health check probes the UI address when it differs from the API address.
- Unit runs never start or check the app (`NO_APP=1`).

**AI-assisted maintenance (PRs #12 and #15)**

- `CLAUDE.md` at the root, plus `src/` and `tests/` files for layer-specific rules.
- Skills `add-api-test`, `add-ui-test` and `add-mocked-test` for adding coverage.

### Not covered (known gaps)

- **Scope:** only the auth and fields areas are tested. Staff, animals, assignments, marketplace and the
  other Rolnopol modules have no coverage.
- **Browsers:** Chromium only. The README shows how to add Firefox or WebKit.
- **No accessibility or visual-regression checks**, and no performance or load tests.
- **2FA login** (HTTP 202) is not exercised.
- **Login and register are rate limited;** very high `--repeat-each` × workers loops against one instance can
  hit the limit.
- **Shared local data:** the persistent local DB is shared by every run. Isolation relies on unique data and
  cleanup, not on a fresh database per run (CI does get a fresh checkout).
