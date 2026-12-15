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

`npm test` runs `test.js` against the CLI in your checkout. It compares two commits and checks that Benchbox cleans up after a command fails.

`npm pack --dry-run` lists the files npm would ship. CI unpacks a real tarball, checks that the `benchbox` command points to `cli.js` and sets `BENCHBOX_TEST_CLI` to that executable for `npm test`. If you add a runtime file, update the `files` list in `package.json`.

## Open a pull request

Keep the change focused. Add a case in `test.js` for changed behavior and update the [README](./README.md) if the public interface changes. Include the commands you ran and what you observed.

Keep command arguments separate and avoid invoking a shell. Only clean up worktrees created by this invocation. Never force removal.

## Review and CI

The [contributor list](./.github/vouched.json) on `main` determines who can run CI. The `vouched` and `unvouched` labels show the author's status. Changing a label or editing the list inside a PR cannot grant access.

The maintainer's own branches run tests directly. For other authors, GitHub reads the list from `main` and requests a test run for the specific commit. Every push from a vouched contributor gets a new run. Unvouched authors can still run `npm test` locally. GitHub may show a separate approval prompt for workflows proposed by forks.

### Manage contributors

Only add people whose code you trust to run on a GitHub runner.

1. Look up the account with GitHub CLI. Replace `USERNAME` with the GitHub login.

   ```sh
   gh api users/USERNAME --jq '{login, id}'
   ```

2. Add the returned object to [the JSON array](./.github/vouched.json) in a pull request. Keep the maintainer entry. Numeric IDs determine access, so renaming an account does not transfer trust.
3. Merge the list change. GitHub rechecks open PRs automatically. To retry, run **Contributor trust** from the Actions tab on `main`.

Remove an entry the same way to stop future runs. Removal does not cancel an active job.

Vouching only allows testing. @carlsp3r still reviews contributor changes before merge.
