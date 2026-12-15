# Contributing to Benchbox

Search [issues](https://github.com/carlsper-studio/benchbox/issues) and [pull requests](https://github.com/carlsper-studio/benchbox/pulls) before filing a new report. Ask usage questions in [Discussions](https://github.com/carlsper-studio/benchbox/discussions). Follow the [security policy](./SECURITY.md) for private reports.

## Reproduce the problem

Use a small public example. Include both revisions, the exact command and the number of runs. Use a trusted example repository. Remove private paths and credentials from command arguments and output.

## Run locally

Use Node.js 22 with npm and Git. A fresh checkout needs no dependency installation.

```sh
npm test
npm pack --dry-run
```

`cli.js` resolves commits, creates detached worktrees and measures the command in alternating order. Run the same command against two different commits. Check the sample counts and verify that a failing command also triggers cleanup.

## Open a pull request

Keep the change focused. Add a case in `test.js` for changed behavior and update the [README](./README.md) if the public interface changes. Include the commands you ran and what you observed.

Keep command arguments separate and avoid invoking a shell. Only clean up worktrees created by this invocation. Never force removal.

## Review and CI

A new PR or push starts as `unvouched`. GitHub can still calculate the size label without running your code. For a contributor PR, @carlsp3r reviews and approves the current commit before applying `vouched`. On his own PRs, the label is his approval. Only @carlsp3r can start the test job by adding this label. GitHub may also ask a maintainer to allow workflows on a fork.

After a change, wait for the new review. To revoke approval, remove `vouched` or add `unvouched`. This blocks merging and does not cancel a job already in progress.
