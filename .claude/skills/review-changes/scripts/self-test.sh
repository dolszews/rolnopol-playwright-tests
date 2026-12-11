#!/usr/bin/env bash
# Self-test for scan-smells.sh and stack-gate.sh. Uses throwaway git repos and a fake `gh` in a temp
# folder; never touches this checkout or GitHub. Usage: .claude/skills/review-changes/scripts/self-test.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fails=0
pass() { echo "ok   - $1"; }
fail() { echo "FAIL - $1"; echo "$2" | sed 's/^/       /'; fails=$((fails + 1)); }

# A repo with an origin: main has one commit, the work branch adds a spec.
new_repo() { # <dir>
  git init -q --bare "$1/origin.git"
  git clone -q "$1/origin.git" "$1/work" 2>/dev/null
  cd "$1/work" || exit 1
  git config user.email t@t && git config user.name t && git config core.autocrlf false
  git checkout -q -b main
  echo '{"name":"x","scripts":{}}' >package.json && git add . && git commit -qm init && git push -q origin main
}

# --- scan-smells: line numbers survive empty and "+"-prefixed added lines
new_repo "$TMP/a"
mkdir -p tests/api && printf 'line1\n\n++i;\nawait page.waitForTimeout(5);\n' >tests/api/x.spec.ts
out=$(bash "$HERE/scan-smells.sh" main 2>&1)
echo "$out" | grep -q 'tests/api/x.spec.ts:4: await page.waitForTimeout(5);' \
  && pass 'scan-smells: line number after a blank and a ++ line' \
  || fail 'scan-smells: line number after a blank and a ++ line' "$out"

# --- scan-smells: added lines that look like diff headers ("++ ", "-- ") are still content
printf -- '++ b/elsewhere.ts\n-- x\nawait page.waitForTimeout(5);\n' >tests/api/y.spec.ts
out=$(bash "$HERE/scan-smells.sh" main 2>&1)
echo "$out" | grep -q 'tests/api/y.spec.ts:3: await page.waitForTimeout(5);' && ! echo "$out" | grep -q elsewhere \
  && pass 'scan-smells: a "++ " content line is not taken for a file header' \
  || fail 'scan-smells: a "++ " content line is not taken for a file header' "$out"
rm tests/api/y.spec.ts

# --- scan-smells: defaults to origin/main when there is no local main
git checkout -q -b work && git branch -q -D main
out=$(bash "$HERE/scan-smells.sh" 2>&1); code=$?
[ $code -eq 0 ] && echo "$out" | grep -q 'x.spec.ts:4' \
  && pass 'scan-smells: works without a local main (uses origin/main)' \
  || fail 'scan-smells: works without a local main (uses origin/main)' "exit $code: $out"

# --- scan-smells: a bad base is reported, not silent
out=$(bash "$HERE/scan-smells.sh" no-such-base 2>&1); code=$?
[ $code -ne 0 ] && echo "$out" | grep -qi 'merge-base' \
  && pass 'scan-smells: reports a base it cannot resolve' \
  || fail 'scan-smells: reports a base it cannot resolve' "exit $code: $out"

# --- stack-gate: fake gh on PATH
mkdir -p "$TMP/bin"
fake_gh() { # <exit-code> <stdout>
  printf '#!/usr/bin/env bash\necho "%s"\nexit %s\n' "$2" "$1" >"$TMP/bin/gh" && chmod +x "$TMP/bin/gh"
}
new_repo "$TMP/b"

fake_gh 0 'main feat/x'
mkdir -p "$TMP/existing-wt" && touch "$TMP/existing-wt/keep"
out=$(PATH="$TMP/bin:$PATH" bash "$HERE/stack-gate.sh" "$TMP/existing-wt" 2>&1); code=$?
[ $code -ne 0 ] && [ -f "$TMP/existing-wt/keep" ] && echo "$out" | grep -q 'already exists' \
  && pass 'stack-gate: refuses an existing worktree folder and leaves it alone' \
  || fail 'stack-gate: refuses an existing worktree folder and leaves it alone' "exit $code: $out"

fake_gh 1 'HTTP 401: Bad credentials'
out=$(PATH="$TMP/bin:$PATH" bash "$HERE/stack-gate.sh" "$TMP/wt1" 2>&1); code=$?
[ $code -ne 0 ] && echo "$out" | grep -q 'gh pr list failed' \
  && pass 'stack-gate: reports a gh failure instead of "no stack"' \
  || fail 'stack-gate: reports a gh failure instead of "no stack"' "exit $code: $out"

fake_gh 0 ''
out=$(PATH="$TMP/bin:$PATH" bash "$HERE/stack-gate.sh" "$TMP/wt0" 2>&1)
echo "$out" | grep -q 'No open PR stack found' && ! echo "$out" | grep -q UNREACHABLE \
  && pass 'stack-gate: no open PRs gives a clean "no stack" message' \
  || fail 'stack-gate: no open PRs gives a clean "no stack" message' "$out"

fake_gh 0 'main no-such-branch'
out=$(PATH="$TMP/bin:$PATH" bash "$HERE/stack-gate.sh" "$TMP/wt2" 2>&1); code=$?
[ $code -ne 0 ] && echo "$out" | grep -q 'no-such-branch: checkout FAILED' && ! echo "$out" | grep -q 'no-such-branch: lint' \
  && pass 'stack-gate: a failed checkout is reported, never gated' \
  || fail 'stack-gate: a failed checkout is reported, never gated' "exit $code: $out"

# --- eval place-files.sh: never overwrite uncommitted edits; overwriting a clean tracked file is the point
EVALS="$HERE/../evals"
for place in "$EVALS"/*/place-files.sh; do
  name=$(basename "$(dirname "$place")")
  target=$(cd "$(dirname "$place")/files" && find . -type f | head -1)
  new_repo "$TMP/e-$name"
  mkdir -p "$(dirname "$target")" && echo 'original' >"$target" && git add . && git commit -qm base
  echo 'my unsaved edit' >"$target"
  out=$(bash "$place" 2>&1); code=$?
  [ $code -ne 0 ] && grep -q 'my unsaved edit' "$target" && echo "$out" | grep -q 'uncommitted' \
    && pass "place-files ($name): refuses to overwrite uncommitted edits" \
    || fail "place-files ($name): refuses to overwrite uncommitted edits" "exit $code: $out"
  git checkout -q -- "$target"
  new_repo "$TMP/n-$name"
  mkdir -p "$(dirname "$target")" && echo 'my untracked draft' >"$target"
  out=$(bash "$place" 2>&1); code=$?
  [ $code -ne 0 ] && grep -q 'my untracked draft' "$target" && echo "$out" | grep -q 'not committed' \
    && pass "place-files ($name): refuses to overwrite an untracked file" \
    || fail "place-files ($name): refuses to overwrite an untracked file" "exit $code: $out"
  cd "$TMP/e-$name/work" || exit 1
  out=$(bash "$place" 2>&1); code=$?
  [ $code -eq 0 ] && ! grep -q '^original$' "$target" \
    && pass "place-files ($name): replaces a clean tracked file" \
    || fail "place-files ($name): replaces a clean tracked file" "exit $code: $out"
done

echo
[ $fails -eq 0 ] && echo "all passed" || echo "$fails failed"
exit $fails
