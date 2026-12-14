---
name: add-api-test
description: Use when adding API test coverage for a Rolnopol endpoint (new resource, new scenario, negative case) in this Playwright framework. Walks through verifying the endpoint, then routes, models, client, fixture, factory, spec, stability run and commit split.
---

# Add API test coverage

Rules live in `CLAUDE.md`, `src/CLAUDE.md` and `tests/CLAUDE.md`. This is the procedure. Do the steps in
order; each "Commit" is its own Conventional Commit.

## 1. Learn the real behaviour first

The app is the source of truth, not the docs or your assumptions.

- Read the route/controller/validator in `../rolnopol` (`api/`, `routes/`, `controllers/`, `helpers/validators.js`).
- Call it live with a throwaway user:
  ```bash
  B=http://localhost:3000/api/v1; E="qa-probe-$RANDOM@test.local"
  R=$(curl -s -X POST $B/register -H 'content-type: application/json' \
    -d "{\"email\":\"$E\",\"displayedName\":\"QA Probe\",\"password\":\"Abcd1234!xyz\"}")
  T=$(echo "$R" | node -pe 'JSON.parse(require("fs").readFileSync(0)).data?.token ?? ""')
  # A 429 or validation error leaves no token: probing without one would record a 401 as the real answer.
  if [ -z "$T" ]; then echo "register failed: $R"; else
    curl -s $B/<endpoint> -H "token: $T" -w '\n%{http_code}\n'
    curl -s -X DELETE $B/users/profile -H "token: $T"   # always clean up
  fi
  ```
- Note the status codes, envelope shape (`data` vs raw body), field types, the unauthenticated answer
  (usually 401), and validation errors.

## 2. Framework code (TDD where there is logic)

1. **Route:** add the path to `API_ROUTES` in `src/config/routes.ts` (functions for `:id` paths).
2. **Model:** add `type` aliases (not interfaces) to `src/api/models.ts`: `NewX` (request) and `X` (response).
3. **Client:** `src/api/<Resource>Api.ts` extends `BaseApiClient`; one method per operation, returning
   `ApiResponse<T>`. Never throw on non-2xx. If there is no `GET /:id`, add `findByName`-style lookups.
4. **Factory:** `src/data/factories/<x>.factory.ts` with `buildX(overrides?)`: unique per call and valid
   against the app's validators. Write the unit test in `tests/unit/factories.spec.ts` **first** (uniqueness,
   each validator rule) and watch it fail.
5. **Fixture:** in `src/fixtures/api.fixtures.ts`, add `<x>Api` (authenticated with `apiToken`) and, for auth
   checks, an anonymous variant. Anything the fixture creates must be removed in its teardown, and the
   removal asserted. Wrap the data it generates: `recordTestData('<x>', buildX())`.

Commit: `feat(api): add <resource> API client`, `feat(data): add <x> factory`, `feat(fixtures): ...`.

## 3. The spec

`tests/api/<resource>.spec.ts`, importing `test`/`expect` from `@src/fixtures`:

- One business scenario per test; the `describe` carries `{ tag: '@api' }`.
- Happy path: create → read back (by the unique name/id) → change → verify → delete → verify gone.
- At least one negative case (unauthenticated → 401, invalid input → 4xx with the app's message).
- Assert only on entities the test created; never list lengths or positions (the DB persists and
  user ids are reused).
- No literal data: factories, overrides, or values derived from fixtures. Wrap what the spec generates in
  `recordTestData('<label>', …)`, so the report shows it.

Write it, run it, and watch it fail first (missing fixture or client); then make it pass.

## 4. Prove it is stable

```bash
npm run test:api -- --repeat-each=3 --workers=4
npm run lint && npm run typecheck && npm run format:check
```

Commit: `test(api): cover <scenario>`. Open one PR per feature branch (`test/api-<resource>`); never merge it.
