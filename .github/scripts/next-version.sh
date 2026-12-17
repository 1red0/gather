#!/usr/bin/env bash
# Prints the next version (X.Y.Z, no "v") for a merge into main.
#
#   next-version.sh <current X.Y.Z> <head branch> <labels, comma separated> [forced bump]
#
# Rules:
#   - forced bump (major|minor|patch), from a manual run, wins
#   - PR labelled "major"                       -> major  (X+1.0.0)
#   - branch hotfix/* (or hotfix-*)             -> patch  (X.Y.Z+1)
#   - branch dependabot/* (dependency updates)  -> patch
#   - any other branch                          -> minor  (X.Y+1.0)
set -euo pipefail

current="$1" branch="${2:-}" labels="${3:-}" forced="${4:-}"

if [[ ! "$current" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
  echo "bad current version: $current" >&2
  exit 1
fi
major="${BASH_REMATCH[1]}" minor="${BASH_REMATCH[2]}" patch="${BASH_REMATCH[3]}"

if [[ -n "$forced" ]]; then
  bump="$forced"
elif [[ ",$labels," == *",major,"* ]]; then
  bump=major
elif [[ "$branch" == hotfix/* || "$branch" == hotfix-* || "$branch" == dependabot/* ]]; then
  bump=patch
else
  bump=minor
fi

case "$bump" in
  major) echo "$((major + 1)).0.0" ;;
  minor) echo "$major.$((minor + 1)).0" ;;
  patch) echo "$major.$minor.$((patch + 1))" ;;
  *) echo "unknown bump: $bump" >&2; exit 1 ;;
esac
