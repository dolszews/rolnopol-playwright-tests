---
name: add-ui-test
description: Use when adding a UI journey test for a Rolnopol page in this Playwright framework (new page object, new user flow, new assertion on a page). Covers inspecting the page, page objects and selector priority, cookie-seeded sessions, cleanup, and stability checks.
---

# Add a UI journey test

Rules: `CLAUDE.md`, `src/CLAUDE.md`, `tests/CLAUDE.md`. This is the procedure.

## 1. Inspect the page and its behaviour

- Markup: `../rolnopol/public/<page>.html`. List `data-testid`s, labels, roles and ids:
  `grep -nE 'data-testid|<label|<form|id="' ../rolnopol/public/<page>.html`
- Behaviour: the page script (`../rolnopol/public/js/pages/<page>.js`, or `public/js/app.js` for
  login/register). Look for redirects (`window.location`, `setTimeout`), success toasts (the shared
  notification component, `role="alert"`), and re-renders during init.
- Decide what the journey proves for the business, and how to verify the result beyond the screen
  (usually through an API client).

## 2. Page object

`src/pages/<Name>Page.ts` extends `BasePage`:

- `protected readonly path = UI_ROUTES.<name>` (add the route to `src/config/routes.ts` first).
- Locators are `readonly` fields. Selector priority: `getByTestId` → `getByRole`/`getByLabel` → id. Use ids
  only when the page has no test ids, and say so in a comment.
- Methods express user intent (`addField(field)`), with no assertions inside.
- If the page renders asynchronously or re-renders while loading, override `goto()` to wait for a
  "settled" signal (see `FieldsPage.waitUntilLoaded()`).
- Before typing into anything a click opened, read the click handler in `../rolnopol/public/js`. If it
  awaits something and then focuses or renders, wait for that last effect (see
  `FieldsPage.openAddFieldModal()`): typing earlier lets the app move focus mid-fill.
- Toasts: `this.notification('text')` from `BasePage`. URL checks: `expect(page).toHaveURL(po.isCurrentUrl)`.

Add the fixture in `src/fixtures/ui.fixtures.ts`. For pages behind login, seed the session with
`seedUiSession(context, apiToken, baseURL)` instead of driving the login form; only the login journey
itself goes through the form.

Commit: `feat(pages): add <Name>Page`, `feat(fixtures): add <name>Page fixture`.

## 3. The spec

`tests/ui/<journey>.spec.ts`, its `describe` tagged `{ tag: '@ui' }`:

- Data from factories. Users created through the UI: `cleanupUsers.track(user)` right after `buildUser()`.
- Web-first assertions only (`await expect(locator).toBeVisible()`); no `waitForTimeout`, no `force`.
- Verify the outcome where it matters: what the user sees **and** what was persisted (through the API).
- Run it and watch it fail before the page object exists; then make it pass.

## 4. Prove it is stable

UI tests against the real app need many repeats: a race that fails 1 run in 20 passes 3 runs in a row
about 85% of the time. Rolnopol rate-limits per IP (100 API requests per 30 s; login and register have their
own limit of 1000), so long runs get 429s and leak users whose teardown was refused. Use an unthrottled
instance.

Run it from a **separate copy** of Rolnopol, never from `../rolnopol`: `NODE_ENV=test` resets the `data/*.json`
files at startup, and those are the files the user's own :3000 instance reads and writes back.

```bash
# once: a separate copy
git clone ../rolnopol ../rolnopol-test
(cd ../rolnopol-test && npm ci && cp .env.example .env)
# in another terminal; stop it afterwards
cd ../rolnopol-test && npx cross-env PORT=3100 NODE_ENV=test node ./api/index.js
# point both the browser and the API calls at it
npx cross-env BASE_URL=http://localhost:3100 API_BASE_URL=http://localhost:3100 playwright test --project=ui-chromium <spec> --repeat-each=20 --workers=4 --retries=0
npm run lint && npm run typecheck && npm run format:check
```

Set `API_BASE_URL` too: if an env file sets it, users would be created on :3000 while the browser uses :3100.

Optionally break an assertion with `--retries=1` to check that the screenshot, video and trace show up,
then revert. Commit: `test(ui): cover <journey>`; one PR on `test/ui-<journey>`.
