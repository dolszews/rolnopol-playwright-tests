# Merging a stack of PRs

A stack is a chain of PRs where each one's base is the previous one's head (`main ← #1 ← #2 ← … ← #n`).
Each PR shows only its own diff, which keeps reviews small, but the merge method decides whether the
stack survives the first merge.

## Recommended: merge commits, bottom to top

1. Turn on "Automatically delete head branches" (Settings → General) once.
2. Merge #1 into `main` with **Create a merge commit**. Its branch is deleted and GitHub retargets #2 to
   `main` on its own.
3. Wait for #2's CI on the new base, merge it the same way, and continue up the chain.

Merge commits keep the original commit SHAs, so every later PR still applies cleanly and the
small Conventional Commits stay in `main`'s history.

## Why not squash or rebase

Squash and rebase merges create new SHAs on `main`. The next PR still contains the old commits, so it
shows them again and often conflicts. Each later branch then needs
`git rebase --onto main <old-base-branch> <branch>` and a force-push before it can merge, once per PR.
Do that only if the owner wants a linear history, and say so in the merge plan.

## Before merging any of it

- Every PR head passes the gate on its own (`scripts/stack-gate.sh`), since each becomes a state of
  `main`. PRs opened before the CI workflow existed have never been checked by CI.
- The top PR's CI is green (it tests the final state).
- Look for branches pushed without a PR (`git branch -r` vs `gh pr list`): their work is not in the stack.
- A fix in a lower PR made after the upper ones were branched has to be carried up (rebase the upper
  branches) or it is overwritten or conflicts later.
