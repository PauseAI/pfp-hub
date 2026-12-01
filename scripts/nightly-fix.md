# The nightly walkthrough failed: bring it up to date

You run unattended. `pfp-hub-nightly-fix`, a timer on Simon's laptop, started you because the latest nightly
walkthrough on `main` failed (README, The walkthrough in CI). Nobody answers questions; finish within three hours. The
lines above this file name the failed run and your worktree, which stands on `origin/main` as it is now. Run no server,
test or walkthrough on this laptop: GitHub runs them.

1. **What failed**: `gh run view <run> --log-failed` (the walkthrough's traceback), and where that says too little, the
   screenshots and the server's log of the run (`gh run download <run> -D /tmp/pfp-hub-nightly-<run>`).
2. **Why**: find the merged pull request that changed what the failing step meets: `git log` from the commit of the last
   green nightly (`gh run list --workflow walkthrough.yml --branch main --event schedule`) to `origin/main`, and
   `gh pr view <n>`. Where a later merge on `main` already changed that step, run the walkthrough on `main` (4) and stop
   without a message if it passes.
3. **Decide**:
   1. Out of date: the hub changed on purpose (the pull request asked for it), and the step still expects what was
      before. Fix the step in `scripts/walkthrough.py`, and where its docstring or README says what the step does, there
      too, so that it checks what the hub now does, no less strictly than the change allows. Touch nothing else.
   2. A flake: the step waited in vain on something no change touched. Run the walkthrough on `main` once (4); if it
      passes, change nothing and tell Simon in one line (6).
   3. Anything else: the hub itself looks wrong (a page that errs, a console error, behaviour no pull request asked
      for), or you cannot tell. Change nothing; tell Simon what you found (6).
4. **Verify on GitHub**: commit on a branch `nightly-fix-<YYYY-MM-DD>`, push it, `gh workflow run walkthrough.yml --ref
   <branch>`, find the run (`gh run list --workflow walkthrough.yml --branch <branch> --limit 1`, a few seconds later)
   and `gh run watch <id> --exit-status`. A step that fails after yours passes is part of the same job: back to 1. Four
   runs at most.
5. **Finish by `CLAUDE.md`, rule 7**, from `gh pr create` on. CI's checks on the pull request stand for `npm run check`
   here: they run the same commands, and `scripts/walkthrough.py` is not among what they test. Then squash-merge, wait
   for Railway's deploy (`/api/health` reports the merged commit), and one real request against production. A refused
   merge you report, never bypass.
6. **Tell Simon** once, in two or three lines, from the vault's root:
   `cd ~/PFP_shared_vault && python3 other-files/discord/discord.py post @simon "<text>"`: which step failed, which pull
   request changed what it meets, what you changed (the link of your pull request) or why you changed nothing.
