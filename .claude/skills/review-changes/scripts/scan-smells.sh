#!/usr/bin/env bash
# Lists likely rule breaks in lines ADDED since <base> (default: origin/main, so a stale or missing
# local main doesn't change the result): committed on this branch, uncommitted, and untracked files
# alike. Hits need a human look: some are legitimate
# (unit self-tests import @playwright/test; app messages in assertions).
# Usage: .claude/skills/review-changes/scripts/scan-smells.sh [base]
BASE=${1:-origin/main}
FROM=$(git merge-base "$BASE" HEAD 2>/dev/null) || {
  echo "scan-smells: no merge-base between '$BASE' and HEAD (fetch origin, or pass a base)" >&2
  exit 1
}
diffs() { # <pathspec...>: merge-base -> working tree, plus untracked files as all-added
  git diff -U0 "$FROM" -- "$@"
  git ls-files --others --exclude-standard -- "$@" | while read -r f; do git diff --no-index -U0 /dev/null "$f"; done
}
check() { # <label> <regex> <pathspec...>
  local label=$1 re=$2; shift 2
  local hits; hits=$(diffs "$@" | awk '
    # A file header runs from "diff " to the first "@@"; only there is "+++ b/..." a file name, so
    # added content that starts with "++ " or "-- " is never mistaken for one.
    /^diff / { header = 1; next }
    header && /^\+\+\+ b\// { file = substr($0, 7); next }
    /^@@/ { header = 0; split($3, a, ","); line = substr(a[1], 2) - 1; next }
    !header && /^\+/ { line++; if (length($0) > 1 && file !~ /\.md$/) print file ":" line ": " substr($0, 2) }' | grep -E "$re")
  [ -n "$hits" ] && printf '\n## %s\n%s\n' "$label" "$hits"
}
check 'Spec imports @playwright/test (allowed only in tests/unit)' "from '@playwright/test'" 'tests/' ':!tests/unit/'
check 'Selector or locator in a spec' "page\.(locator|getBy)|\\\$\\(|querySelector" 'tests/' ':!tests/unit/'
check 'Raw API path or URL in a spec' "['\"\`]/api/|https?://" 'tests/' ':!tests/unit/'
check 'Literal test data in a spec' "@[a-z0-9.-]+\.(com|pl|local)|password: *['\"]|name: *['\"]" 'tests/' ':!tests/unit/'
check 'Hard wait / forced action / focused or failing test' "waitForTimeout|force: *true|networkidle|test\.only|test\.fail\(|describe\.only" 'tests/' 'src/'
check 'Hooks (prefer fixtures; shared state breaks fullyParallel)' "beforeAll|afterAll|beforeEach|afterEach|mode: *'serial'" 'tests/'
check 'Count or position against the real app' "toHaveCount|toHaveLength|\.length\)|\.first\(\)|\.nth\(|\[0\]" 'tests/api/' 'tests/ui/'
check 'Interface model (models must be type aliases)' "^export interface" 'src/api/models.ts'
check 'Possible secret' "(token|secret|password|api[_-]?key) *[:=] *['\"][A-Za-z0-9_\-]{12,}" '.'
{ git diff --name-only "$FROM"; git ls-files --others --exclude-standard; } | grep -q '\.env\.local$' \
  && printf '\n## .env.local is in the change: must never be committed\n'
exit 0
