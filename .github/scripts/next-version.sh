#!/usr/bin/env bash
# Version helpers for .github/workflows/version.yml.
#
#   next-version.sh bump-type <head branch> <labels, comma separated>
#     prints the bump one merged PR asks for: major | minor | patch | none
#   next-version.sh apply <current X.Y.Z> <major|minor|patch>
#     prints the next version (X.Y.Z, no "v")
#
# Bump per PR:
#   - PR labelled "major"                        -> major  (X+1.0.0)
#   - quiet/* (docs, .github/ only)              -> none
#   - hotfix/*, bugfix/* (or -*), dependabot/*   -> patch  (X.Y.Z+1)
#   - feature/* or any other branch              -> minor  (X.Y+1.0)
# A release takes the biggest bump of all PRs merged since the last tag.
set -euo pipefail

case "${1:-}" in
  bump-type)
    branch="${2:-}" labels="${3:-}"
    if [[ ",$labels," == *",major,"* ]]; then
      echo major
    elif [[ "$branch" == quiet/* ]]; then
      echo none
    elif [[ "$branch" == hotfix/* || "$branch" == hotfix-* || "$branch" == bugfix/* || "$branch" == bugfix-* || "$branch" == dependabot/* ]]; then
      echo patch
    else
      echo minor
    fi
    ;;
  apply)
    current="$2" bump="$3"
    if [[ ! "$current" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
      echo "bad current version: $current" >&2
      exit 1
    fi
    major="${BASH_REMATCH[1]}" minor="${BASH_REMATCH[2]}" patch="${BASH_REMATCH[3]}"
    case "$bump" in
      major) echo "$((major + 1)).0.0" ;;
      minor) echo "$major.$((minor + 1)).0" ;;
      patch) echo "$major.$minor.$((patch + 1))" ;;
      *) echo "unknown bump: $bump" >&2; exit 1 ;;
    esac
    ;;
  *)
    echo "usage: next-version.sh bump-type <branch> <labels> | apply <X.Y.Z> <bump>" >&2
    exit 1
    ;;
esac
