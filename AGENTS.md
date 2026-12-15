# Benchbox

Run a command against two Git revisions in separate worktrees and compare median runtimes.

## Local checks

Use Node.js 22 and npm with Git. The package uses JavaScript modules and has no dependencies or build step.

```sh
npm test
npm pack --dry-run
```

## Source and tests

`cli.js` resolves commits, creates detached worktrees and measures the command in alternating order.
`test.js` runs with the built-in Node.js test runner. Run the same command against two different commits. Check the sample counts and verify that a failing command also triggers cleanup.

## Conventions

Keep command arguments separate and avoid invoking a shell. Only clean up worktrees created by this invocation. Never force removal.

Keep the README examples aligned with the public interface. If the package contents change, check the `files` list in `package.json`.

## Review

Treat .github/vouched.json on main as the contributor list. Only change membership at Carl's explicit request. Labels reflect trust and cannot grant it. Keep privileged jobs separate from test code.
