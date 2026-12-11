#!/usr/bin/env bash
# Copies this eval's files into the current directory (meant to be an eval sandbox copy of the repo).
# Replacing a clean tracked file is intended; uncommitted edits and untracked files are never overwritten.
set -eu
SRC="$(dirname "$0")/files"
dirty=""
untracked=""
while read -r f; do
  [ -e "$f" ] || continue
  # `git diff` ignores untracked files, so ask git whether it knows the file at all first.
  if ! git ls-files --error-unmatch -- "$f" >/dev/null 2>&1; then untracked="$untracked $f"
  elif ! git diff --quiet HEAD -- "$f" 2>/dev/null; then dirty="$dirty $f"; fi
done < <(cd "$SRC" && find . -type f)
if [ -n "$dirty$untracked" ]; then
  [ -n "$dirty" ] && echo "place-files: refusing to overwrite files with uncommitted changes:$dirty" >&2
  [ -n "$untracked" ] && echo "place-files: refusing to overwrite files that are not committed:$untracked" >&2
  echo "place-files: run it in a sandbox copy of the repo" >&2
  exit 1
fi
cp -R "$SRC/." .
