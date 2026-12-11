# Security policy

This repository is a Playwright test framework for the [Rolnopol](https://github.com/jaktestowac/rolnopol)
demo app. It ships no production code; only the latest commit on `main` is maintained.

## Reporting a vulnerability

Please **do not open a public issue**. Report it privately instead:
[Security → Report a vulnerability](https://github.com/dolszews/rolnopol-playwright-tests/security/advisories/new).

Examples worth reporting: a leaked token or credential in the code or history, a workflow that could expose
secrets or run untrusted code, or a vulnerable dependency that Dependabot has not flagged.

I aim to reply within 7 days and will credit you in the advisory unless you prefer otherwise.

## Out of scope

Vulnerabilities in Rolnopol itself belong to its own repository: https://github.com/jaktestowac/rolnopol.
Rolnopol is a deliberately simple training app, so its known defects (listed in the README under
"Known application defects") are not security reports.
