---
name: review-changes
description: Use before committing, opening, approving or merging anything in this Rolnopol Playwright framework: a working-tree diff, a branch, a PR, or the whole stack of stacked PRs. Verifies with evidence that the change is valid, stable and committable (quality gate, affected projects, repeat runs, CI), and reviews added or changed tests for dynamic test data, preconditions, fixture/hook setup and teardown, and clean data-driven cases. Use it whenever the user asks "can this be merged", "review the PRs", "is it ready to commit", or "check these tests", even if they do not say "review".
---

# Review changes before commit or merge

Rules live in `CLAUDE.md`, `src/CLAUDE.md` and `tests/CLAUDE.md`; this skill is how to check a change
against them and prove it works. A review is only as good as its evidence: every "passes" in the report
must come from a command you ran (or a CI check you read) in this session.

## 1. Pin down what is being reviewed

| Target           | Diff to read                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| Uncommitted work | `git diff HEAD` (plus untracked: `git status -s`)                                  |
| A branch         | `git diff <base>...<branch>`                                                       |
| A PR             | `gh pr view <n> --json baseRefName,headRefName,files,commits` then the branch diff |
| A stack of PRs   | each PR against **its own base**, bottom to top                                    |

For a stack, first map it: `gh pr list --state open --json number,headRefName,baseRefName,mergeable`.
Each PR's base must be the previous PR's head and the bottom one must target `main`. Report a fork (two
PRs on the same base): they merge independently, and the second one to merge must be rechecked on the
result of the first. Branches that exist on the remote with no PR are worth reporting too (work that
would be left behind).

## 2. Gather evidence (run, then read the output)

1. **Quality gate at the head being reviewed:**
   `npm run lint && npm run typecheck && npm run format:check && npm run test:unit`
2. **Affected projects:** `api` for `src/api`, `tests/api`, factories; `ui-chromium` for `src/pages`,
   `src/auth`, `tests/ui`; `mocked` for `src/mocks`, `tests/mocked`; all of them for `config/`,
   `playwright.config.ts`, `src/fixtures`, `package.json`. The app must be up (`curl -s localhost:3000`).
3. **Stability of new or changed tests**, always with `--retries=0 --workers=4`:
   - API and mocked specs: `--repeat-each=3` at least.
   - UI specs against the real app: `--repeat-each=20` or more. A test that fails 1 run in 20 passes three
     runs in a row about 85% of the time, so three repeats prove little for a timing race. (That is how
     the add-field focus race in `FieldsPage` slipped past a 3× run.)
   - Rolnopol allows 100 API requests per 30 s per IP. The API clients are exempt through `SYNTHETIC_TOKEN`
     (a run warns when the app doesn't accept it); browser requests are not, so long UI repeat runs get
     HTTP 429. For them, start a second, unthrottled instance from a **separate copy**
     (`npm run app:setup -- ../rolnopol-test`), never from `../rolnopol`: `NODE_ENV=test` resets the shared
     `data/*.json` files. Start it with `npx cross-env PORT=3100 NODE_ENV=test node ./api/index.js` and run
     with `npx cross-env BASE_URL=http://localhost:3100 API_BASE_URL=http://localhost:3100 …`.
     Stop it afterwards. Do not restart the user's own instance.
   - On a failure, open the screenshot in `test-results/` before guessing: it usually shows the race.
     A retry-only pass is a flake, and so is any failure that is not a 429.
4. **Every PR in a stack must stand alone**, because each one becomes a commit on `main`. Run
   `scripts/stack-gate.sh` (gate + unit at every branch head in a throwaway worktree). PRs that predate
   the CI workflow have never been checked by CI, so this is their only evidence. The script runs no
   e2e tests: for heads that change `tests/` or `src/`, also run the affected projects once there.
   Note any head whose state a later PR fixes (a rule break, a leak): `main` must not stop there,
   so the merge plan has to go straight past it.
5. **CI:** `gh pr checks <n>`. Pending is not green; wait or say it is pending.
6. **Static smells:** `scripts/scan-smells.sh [base]` (default `origin/main`) lists rule breaks in the
   added lines only (committed since `<base>`, uncommitted, and untracked files).
   Every hit needs a look; some are fine (an expected app message in an assertion, unit self-tests).

After changing any script here, run `scripts/self-test.sh` (throwaway repos and a fake `gh`; it never
touches this checkout or GitHub).

If the app is down or a step cannot run, say so in the report: an unverified item is not a passed item.

## 3. Review the tests

Read each added or changed spec and the fixtures it uses. For each question, a "no" is a finding.

### Dynamic data

- Is every entity built by a factory (`buildUser()`, `buildField()`, or a new `buildX()`), with overrides
  only for the value the test is about? Literal emails, names, ids or passwords are findings.
- Is it unique per call (timestamp + random) so parallel workers, `--repeat-each` and leftover data in the
  persistent JSON DB never collide? Is a new factory pinned in `tests/unit/factories.spec.ts`?
- Is generated data wrapped in `recordTestData()`, as it is sent (invalid values included)? Does every new secret
  field stay out of it, and out of `expect` messages, which the report shows as step titles?
- Are derived values derived (`${user.password}-wrong`, `field.area + 1`) instead of retyped?
- Does the test assert only on what it created (by unique name/id)? List length, "first row", or a
  hardcoded id against the real app is a flake waiting to happen: user ids are reused after deletion.
  Exact counts are fine in mocked tests, where the data is fully controlled.

### Preconditions

- Is the state the test needs (a user, a session, an existing field) arranged through the API in a
  fixture, not clicked through the UI? UI setup is slow and fails for the wrong reason.
- Does the fixture assert its own setup with a message (`expect(status, \`register ${email}\`).toBe(201)`)
  so a broken precondition fails in setup, not as a confusing assertion later?
- Mocked tests: is `mockApi(page)` installed before navigation, are defaults present for every call the
  page makes, and does the test override only the endpoint it is about?

### Setup and teardown (hooks)

The framework prefers fixtures to hooks: a fixture is created only for tests that ask for it, composes,
and keeps its teardown next to its setup. When you see a hook, ask whether a fixture would do.

- `beforeEach` that builds clients, pages or data belongs in `src/fixtures/` (the file of its layer).
- `beforeAll`/`afterAll` with shared mutable state breaks under `fullyParallel` and `--repeat-each`
  (tests in one file run in different workers). `test.describe.configure({ mode: 'serial' })` to make
  tests depend on each other is a finding: each test must arrange its own state.
- Teardown undoes everything setup created and **asserts** the undo (delete → 200). Users created
  outside `registeredUser` are passed to `cleanupUsers.track(user)` right after `buildUser()`, before
  anything can fail.
- Mocked fixtures assert `api.unmockedCalls` is empty in teardown.
- Waiting: web-first assertions and page readiness (`FieldsPage.goto()` waits for load). No
  `waitForTimeout`, `force: true`, `networkidle`, or sleeps; no `test.only`, `test.fail()` or bare `test.skip`.

### Data-driven tests

The reference pattern is `tests/mocked/fields.mocked.spec.ts`. A clean parameterized spec has:

- A typed case interface and a `const cases: Case[]` array: the data reads as a table, separate from the loop.
- One `test()` per case, generated at describe level (`for (const c of cases) test(...)`), never a loop of
  assertions inside one test (the first failure hides the rest and the report shows one test).
- Unique, readable titles built from the case (`renders the "${state}" state ...`), so the
  report, `-g` and `--repeat-each` address each case.
- Per-case behaviour expressed as data or small `arrange`/`assert` callbacks, not `if (case.x)` branches
  in the test body. Expectations in a callback named `assert` (ESLint counts it as an assertion).
- Per-case metadata (a known defect) as an `annotation`, not as `test.fail()`.
- Large or shared payloads in `src/data/mocks/*.json`, typed on import; data that must be unique still
  comes from factories, even inside a case table.

### Layers and app truth

- Specs import `test`/`expect` from `@src/fixtures`; no selectors, `page.locator`, raw `/api/...` paths or
  URLs in `tests/`. New paths go in `src/config/routes.ts`; new models are `type` aliases.
- Page objects: readonly locators, intent methods, no assertions except readiness waits, selector
  priority test id → role/label → id.
- Page-object actions vs. the app's own event handlers: for every click that opens or changes
  something before typing, read the handler in `../rolnopol/public/js`. An `await` inside it (data
  lookup, then `focus()` or render) or a listener bound late in `init()` means the page object must wait
  for the handler's last effect, not just for visibility.
- Clients never throw on non-2xx.
- Any status code, message, selector or response shape the change encodes: check it against
  `../rolnopol/api`, `../rolnopol/public/js` or a curl call. The plan was wrong about these before.
- A known app defect is pinned with an `issue` annotation and listed in the README's
  "Known application defects" section.

## 4. Review the commits and the PR

- Conventional Commits (`feat(scope):`, `test(api|ui|mocked|unit):`, `fix`, `chore`, `ci`, `docs`,
  `refactor`), one logical change each, attribution trailer present.
- Branch named `feat/…`, `test/…`, `fix/…`, `ci/…`, `docs/…`; one feature per PR.
- No `.env.local`, tokens or other secrets in the diff (`git diff <base>... --stat` plus a look at any
  env file). README and CLAUDE.md files updated when behaviour, commands or rules changed.
- Never merge: the repository owner does.

## 5. Report

Use this structure, for a single change or per PR in a stack (bottom to top):

```
## <PR #n / branch> — <title>
Verdict: READY | READY AFTER FIXES | NOT READY
Evidence: gate ok/fail · unit n/n · api/ui/mocked n/n ×3 · CI pass/pending/none
Findings:
- [blocker|should-fix|nit] path:line — what is wrong, why it matters, the fix
```

Blocker: wrong behaviour, a failing or flaky test, a broken rule that will cost later (literal data
against the real DB, missing cleanup, leaked secret). Should-fix: maintainability or clarity that is
cheap now. Nit: taste. End with a merge plan: order, merge method, and anything to do first.
For a stack, say how it should be merged (see `references/stacked-prs.md`).

### Save the review

Write each PR's review to `docs/local/reviews/` (git-excluded, so it is never committed), one file per PR:

- Name: `pr-<n>-<slug>.md`. `<n>` is the PR number without padding; `<slug>` is a short lowercase
  kebab-case summary of what the PR does, taken from its title without the Conventional Commits type, scope
  or trailing "(Test n)" (e.g. `fix(mocks): method-scoped mocks, per-request timestamps, servedCalls` →
  `pr-22-method-scoped-mocks-and-served-calls.md`). Keep it to roughly 2–7 words.
- If a file for that PR already exists, this is a re-review: add a round to that file (see below) rather
  than creating a second file.
- With no PR yet, hold the review in the conversation; save it once the PR has a number.

Start the file with this header, then the verdict, then `## Evidence`, findings and merge plan:

```
# Review: PR #<n> — <PR title>

- PR: <PR URL>
- Branch: `<head branch>` (base `<base>`)
- Date: <YYYY-MM-DD>
- Method: how it was checked (skill, trial merge, what was run or only read)

Verdict: **READY | READY AFTER FIXES | NOT READY**. One-sentence reason.
```

### Re-reviews (round 2 and later)

The first review is round 1. Each re-review appends a section to the end of the same file:

```
## Round <k> — <YYYY-MM-DD>

- Head: <short sha> · Method: full | partial: commits <from>..<to> (say why partial)

Verdict: **…**. One-sentence reason.

### Evidence
### Earlier findings
- [fixed <sha>] path:line — short title
- [still open] path:line — short title (what is still wrong)
- [won't fix] path:line — short title (the agreed reason)
- [obsolete] path:line — short title (the code is gone or the finding no longer applies)
### New findings
- [blocker|should-fix|nit] path:line — what is wrong, why it matters, the fix
### Merge plan
```

- Full by default: re-run the whole gate, the affected projects ×3 and CI, and re-read the whole PR diff,
  not only the commits added since the last round. Fixes can break code that was fine before. Run a
  partial round only when the user asks for one, and say so in its Method line.
- Give every finding from all earlier rounds that is not yet closed a status, and check each status
  against the current code. A finding counts as fixed only when the code shows it. Re-list a
  `still open` finding in each later round until it is closed.
- Do not edit earlier rounds; they are the record. The only change above the new round is the verdict
  line under the header, which always shows the latest round's verdict, followed by `(round <k>)`.
