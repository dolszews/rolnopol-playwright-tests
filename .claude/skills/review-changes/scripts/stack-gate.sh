#!/usr/bin/env bash
# Runs lint, typecheck, format:check and unit tests at the head of every open PR in a stack,
# bottom (base main) to top, in a throwaway worktree so the working copy is untouched.
# Usage: .claude/skills/review-changes/scripts/stack-gate.sh [worktree-dir]
set -u
REPO=$(git rev-parse --show-toplevel)
WT=${1:-"$REPO/../.review-gate-worktree"}

# Order the open PRs by walking from main up the base -> head chain.
mapfile -t BRANCHES < <(gh pr list --state open --limit 100 --json headRefName,baseRefName \
  --jq '.[] | "\(.baseRefName) \(.headRefName)"' | awk '
  { next_of[$1] = $2 } END { b = "main"; while (b in next_of) { b = next_of[b]; print b } }')
[ ${#BRANCHES[@]} -eq 0 ] && { echo "No open PR stack found on main."; exit 1; }

git -C "$REPO" fetch -q origin
git -C "$REPO" worktree add -f --detach "$WT" origin/main >/dev/null
trap 'git -C "$REPO" worktree remove --force "$WT"' EXIT
cd "$WT" || exit 1

status=0
for b in "${BRANCHES[@]}"; do
  git checkout -q --detach "origin/$b"
  npm ci --silent >/dev/null 2>&1 || { echo "$b: npm ci FAILED"; status=1; continue; }
  line="$b:"
  for s in lint typecheck format:check test:unit; do
    if ! grep -q "\"$s\"" package.json; then line+=" $s=n/a"; continue; fi
    if npm run -s "$s" >/dev/null 2>&1; then line+=" $s=ok"; else line+=" $s=FAIL"; status=1; fi
  done
  echo "$line"
done
exit $status
