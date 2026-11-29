#!/usr/bin/env bash
# Builds the prototype and publishes it (README, Publish): pushes the branch, writes the static
# export into out/, makes it the one commit of the repository that GitHub Pages serves, and
# waits until the site serves this build.
set -euo pipefail
cd "$(dirname "$0")/.."

BRANCH=messaging-prototype
PAGES_REPO=git@github.com:SimonSkade1/pfp-hub-messaging-prototype.git
SITE=https://simonskade1.github.io/pfp-hub-messaging-prototype

# The branch itself, or a worktree's own branch beside it (messaging-prototype-people), whose head is
# pushed to the branch: an item that runs beside another has a worktree of its own.
case "$(git branch --show-current)" in
  "$BRANCH" | "$BRANCH"-*) ;;
  *)
    echo "Not on the branch $BRANCH, nor on a worktree's $BRANCH-<name>." >&2
    exit 1
    ;;
esac
if [ -n "$(git status --porcelain)" ]; then
  echo "Commit first: what is published is a commit of $BRANCH." >&2
  exit 1
fi
# Only ever this branch: nothing of the prototype goes to main. Never forced: a head that is
# behind the branch is refused, and is rebased onto origin/messaging-prototype first.
git push --quiet origin "HEAD:$BRANCH"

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
