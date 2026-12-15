# Benchbox

Run the same command against two Git revisions and compare median wall-clock time.
Benchbox includes process startup in each measurement. It needs Node.js 20+ and Git.

```sh
npx benchbox compare main HEAD --runs 7 -- node benchmark.js
npx benchbox compare HEAD~1 HEAD --json -- node benchmark.js > timings.json
```

Run it inside a regular Git repository. The command and its arguments follow the
double dash. Benchbox runs the executable directly, so shell operators such as
pipes need an explicit shell. Use only trusted commands and revisions.

## Reading the result

Benchbox creates two detached worktrees under the repository's `.worktrees/`
directory and alternates execution order. Each revision gets five runs by default.
A positive percentage means the candidate took longer. JSON includes both commit
IDs, every sample in milliseconds, the medians and the percentage change.

The worktrees contain committed files. Benchbox skips dependency installation,
so start with a self-contained benchmark. Each worktree persists across rounds.
Use a repeatable command and account for any caches it creates. Command output
on stdout is suppressed. Errors go to stderr and a failing command stops the run.

Benchbox asks Git to remove its temporary worktrees on completion. If Git
refuses, Benchbox prints the path for inspection. Use `git worktree list`
to find checkouts left by an interrupted process.

## Development

Run `npm test` to exercise both successful and failing commands in a temporary Git repository.

MIT licensed.
