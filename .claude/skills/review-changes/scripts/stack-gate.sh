#!/usr/bin/env bash
# Runs lint, typecheck, format:check and unit tests at the head of every open PR in a stack,
# bottom (base main) to top, in a throwaway worktree so the working copy is untouched.
# Usage: .claude/skills/review-changes/scripts/stack-gate.sh [worktree-dir]
set -u
REPO=$(git rev-parse --show-toplevel)
WT=${1:-"$REPO/../.review-gate-worktree"}
# The worktree must be new: the loop below detaches and walks whatever repo it finds there.
[ -e "$WT" ] && { echo "stack-gate: $WT already exists; remove it or pass another folder"; exit 1; }

# Order the open PRs by walking from main up the base -> head tree (breadth-first). A base can
# have several PRs on it (the stack forks); every one of them is checked.
PAIRS=$(gh pr list --state open --limit 200 --json headRefName,baseRefName \
  --jq '.[] | "\(.baseRefName) \(.headRefName)"') || { echo "stack-gate: gh pr list failed (auth? network?)"; exit 1; }
mapfile -t BRANCHES < <(awk '
  NF == 2 { kids[$1] = kids[$1] " " $2; heads[$2] = 1 }
  END {
    q[1] = "main"; n = 1
    for (i = 1; i <= n; i++) { k = split(kids[q[i]], c, " "); for (j = 1; j <= k; j++) { q[++n] = c[j]; print c[j]; seen[c[j]] = 1 } }
    for (h in heads) if (!(h in seen)) print "UNREACHABLE " h > "/dev/stderr"
  }' <<<"$PAIRS")
[ ${#BRANCHES[@]} -eq 0 ] && { echo "No open PR stack found on main."; exit 1; }
echo "Checking ${#BRANCHES[@]} PR heads: ${BRANCHES[*]}"

git -C "$REPO" fetch -q origin || { echo "stack-gate: git fetch failed"; exit 1; }
git -C "$REPO" worktree add --detach "$WT" origin/main >/dev/null || { echo "stack-gate: worktree add failed"; exit 1; }
trap 'git -C "$REPO" worktree remove --force "$WT"' EXIT
cd "$WT" || exit 1

status=0
for b in "${BRANCHES[@]}"; do
  # Never gate the previous head under this branch's name (fork PR, branch deleted since listing).
  git checkout -q --detach "origin/$b" 2>/dev/null || { echo "$b: checkout FAILED"; status=1; continue; }
  npm ci --silent >/dev/null 2>&1 || { echo "$b: npm ci FAILED"; status=1; continue; }
  line="$b:"
  for s in lint typecheck format:check test:unit; do
    if ! grep -q "\"$s\"" package.json; then line+=" $s=n/a"; continue; fi
    if npm run -s "$s" >/dev/null 2>&1; then line+=" $s=ok"; else line+=" $s=FAIL"; status=1; fi
  done
  echo "$line"
done
exit $status
