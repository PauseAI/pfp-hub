#!/usr/bin/env bash
# Builds the prototype and publishes it (README, Publish): pushes the branch, writes the static
# export into out/, makes it the one commit of the repository that GitHub Pages serves, and
# waits until the site serves this build.
set -euo pipefail
cd "$(dirname "$0")/.."

BRANCH=v2-prototype
PAGES_REPO=git@github.com:SimonSkade1/pfp-hub-v2-prototype.git
SITE=https://simonskade1.github.io/pfp-hub-v2-prototype

if [ "$(git branch --show-current)" != "$BRANCH" ]; then
  echo "Not on the branch $BRANCH." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "Commit first: what is published is a commit of $BRANCH." >&2
  exit 1
fi
# Only ever this branch: nothing of the prototype goes to main.
git push --quiet origin "$BRANCH:$BRANCH"

build="$(git rev-parse --short HEAD)-$(date -u +%Y%m%d-%H%M%S)"
rm -rf out
BUILD_ID="$build" npx next build

# The export alone, as one commit without a past: the public repository holds no source.
git -C out init --quiet --initial-branch main
git -C out add --all
git -C out commit --quiet --message "Build $build"
git -C out push --quiet --force "$PAGES_REPO" main
rm -rf out/.git

echo "Pushed build $build. Waiting for $SITE/ to serve it ..."
for _ in $(seq 60); do
  if curl --silent --fail "$SITE/pages.json?$(date +%s)" | grep --quiet "\"$build\""; then
    echo "Published: $SITE/"
    exit 0
  fi
  sleep 5
done
echo "$SITE/ does not serve build $build after 5 minutes: see the repository's Pages settings." >&2
exit 1
