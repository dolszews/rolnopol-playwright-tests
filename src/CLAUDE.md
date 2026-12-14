# Framework code (src/)

| Folder             | Holds                                                                             |
| ------------------ | --------------------------------------------------------------------------------- |
| `config/routes.ts` | Every API path and UI route. Add new ones here first.                             |
| `api/`             | `BaseApiClient` + one client per resource; `models.ts` for response/request types |
| `pages/`           | Page objects extending `BasePage`                                                 |
| `auth/`            | `seedUiSession()`: cookie login from an API token                                 |
| `data/factories/`  | `buildX(overrides?)` for test data; `data/mocks/` for static mock payloads        |
| `mocks/`           | `mockApi()` and per-page default mocks                                            |
| `fixtures/`        | One file per layer (`api`, `ui`, `mocked`), merged in `index.ts`; `testData.ts`   |

## API clients

- Extend `BaseApiClient` and call `this.send<T>(method, API_ROUTES.x, body?)`. It never throws on non-2xx:
  return `ApiResponse<T>` and let the test assert status/body. Negative tests depend on this.
- Rolnopol responses use the envelope `{ success, timestamp, data?, error?, message? }` (`ApiEnvelope<T>`).
- Auth header is `token: <jwt>` (the client sets it when constructed with a token). Every call also carries
  `X-Synthetic-Token`, which lifts the API rate limit.
- Need the payload of a response? Assert the status, then `expectData(res, 'label')`: it asserts `data` is
  present and returns it typed. Never write `body.data!`.
- Rolnopol has no `GET /fields/:id`; look entities up through the list (`findByName`). Lookup helpers
  like `findByName` are the one exception to "never throw": they throw when the list can't be read, so
  "not found" is never a misread response. Negative tests call `list()` and assert the status.
- Declare models as `type` aliases, not `interface`, so they work with `toMatchObject`.

## Page objects

- Locators are `readonly` fields; methods describe user intent (`register(user)`, `addField(field)`).
  No assertions inside page objects, except readiness waits like `FieldsPage.waitUntilLoaded()`.
- Selector priority: `getByTestId` → `getByRole`/`getByLabel` → id. Use ids only where the page has no test
  ids (the fields page), and keep them inside the page object.
- Toasts come from the app's shared notification component (`role="alert"`): use `BasePage.notification()`.
- `FieldsPage.goto()` waits until the page's init sequence ends: the page re-renders the field list
  while loading, so asserting earlier can see a transient state.
- `FieldsPage.openAddFieldModal()` waits for the end of the app's async click handler (focus on the name
  input) before typing; filling earlier lets the app move focus mid-fill. Check app handlers for such
  async steps before typing into anything a click just opened.

## Factories

- Output must pass the app's own validators. Check them in `../rolnopol/helpers/validators.js` and
  `../rolnopol/public/js/app.js` (e.g. displayedName `^[a-zA-Z0-9\s\-_]{3,20}$`, optional strong-password rule).
- Unique per call (timestamp + random) so parallel workers and repeated runs never collide.
- Pin each rule with a test in `tests/unit/factories.spec.ts`.

## Fixtures

- Add a fixture to the file of its layer: `api.fixtures.ts` (clients, users), `ui.fixtures.ts` (page objects
  on the real app; extends the API fixtures), `mocked.fixtures.ts` (pages on a mocked API). A new layer gets
  its own file, added to `mergeTests` in `index.ts`. Specs import only `@src/fixtures`.
- Wrap data a fixture generates in `recordTestData('<label>', buildX())`: it shows the data as a `test data`
  annotation in the report, without passwords and tokens. A new secret field must be added to `hideSecrets()`
  in `testData.ts`.
- `expect` messages become step titles in the report, also when they pass: never put a token or a whole
  register/login response in one.
- Teardown must undo what setup created and **assert** the undo worked (e.g. delete user → 200).
- `mockApi(page)` routes on the whole browser context (popups included); the `mocked` project blocks service
  workers, whose requests would bypass routing.
- Mocked-page fixtures: seed a fake session, call `mockApi(page)` **before** any navigation, install
  defaults, and assert `api.unmockedCalls` is empty in teardown.
- To find which calls a new page makes, run it with the guard and no defaults: the teardown failure lists
  every call.
