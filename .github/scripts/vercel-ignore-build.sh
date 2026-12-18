#!/usr/bin/env bash
# Vercel's "ignored build step" (vercel.json ignoreCommand): exit 0 skips the
# deployment, exit 1 builds it.
#
# Production deploys only for releases: the merge of a release-please PR
# ("chore(main): release X.Y.Z"). Other merges into main (feat:, fix:, ci:,
# ...) wait for the next release instead of each deploying on their own, so
# every release reaches production once. Previews (PR branches) always build.
if [[ "${VERCEL_ENV:-}" != production ]]; then
  echo "Preview deployment: building."
  exit 1
fi
if [[ "${VERCEL_GIT_COMMIT_MESSAGE:-}" == "chore(main): release "* ]]; then
  echo "Release commit: deploying to production."
  exit 1
fi
echo "Not a release commit: skipping production. It goes out with the next release."
exit 0
