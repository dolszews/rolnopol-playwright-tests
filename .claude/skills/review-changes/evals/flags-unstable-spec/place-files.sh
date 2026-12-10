#!/usr/bin/env bash
# Copies this eval's files into the current directory (meant to be an eval sandbox copy of the repo).
# Replacing a clean tracked file is intended; uncommitted edits are never overwritten.
set -eu
SRC="$(dirname "$0")/files"
dirty=""
while read -r f; do
  if [ -e "$f" ] && ! git diff --quiet HEAD -- "$f" 2>/dev/null; then dirty="$dirty $f"; fi
done < <(cd "$SRC" && find . -type f)
if [ -n "$dirty" ]; then
  echo "place-files: refusing to overwrite files with uncommitted changes (run in a sandbox copy):$dirty" >&2
  exit 1
fi
cp -R "$SRC/." .
