#!/usr/bin/env bash
# Lists likely rule breaks in lines ADDED since <base> (default: main). Hits need a human look:
# some are legitimate (unit self-tests import @playwright/test; app messages in assertions).
# Usage: .claude/skills/review-changes/scripts/scan-smells.sh [base]
BASE=${1:-main}
added() { git diff -U0 "$BASE"...HEAD -- "$@" | grep -E '^\+[^+]' ; }
check() { # <label> <regex> <pathspec...>
  local label=$1 re=$2; shift 2
  local hits; hits=$(git diff -U0 "$BASE"...HEAD -- "$@" | awk '
    /^\+\+\+ b\// { file = substr($0, 7) } /^@@/ { split($3, a, ","); line = substr(a[1], 2) - 1 }
    /^\+[^+]/ { line++; if (file !~ /\.md$/) print file ":" line ": " substr($0, 2) }' | grep -E "$re")
  [ -n "$hits" ] && printf '\n## %s\n%s\n' "$label" "$hits"
}
check 'Spec imports @playwright/test (allowed only in tests/unit)' "from '@playwright/test'" 'tests/' ':!tests/unit/'
check 'Selector or locator in a spec' "page\.(locator|getBy)|\\\$\\(|querySelector" 'tests/' ':!tests/unit/'
check 'Raw API path or URL in a spec' "['\"\`]/api/|https?://" 'tests/' ':!tests/unit/'
check 'Literal test data in a spec' "@[a-z0-9.-]+\.(com|pl|local)|password: *['\"]|name: *['\"]" 'tests/' ':!tests/unit/'
check 'Hard wait / forced action / focused or failing test' "waitForTimeout|force: *true|networkidle|test\.only|test\.fail\(|describe\.only" 'tests/' 'src/'
check 'Hooks (prefer fixtures; shared state breaks fullyParallel)' "beforeAll|afterAll|beforeEach|afterEach|mode: *'serial'" 'tests/'
check 'Count or position against the real app' "toHaveCount|\.length\)|\.first\(\)|\.nth\(|\[0\]" 'tests/api/' 'tests/ui/'
check 'Interface model (models must be type aliases)' "^export interface" 'src/api/models.ts'
check 'Possible secret' "(token|secret|password|api[_-]?key) *[:=] *['\"][A-Za-z0-9_\-]{12,}" '.'
added '.env.local' '*.env.local' >/dev/null && echo -e '\n## .env.local is in the diff: must never be committed'
exit 0
