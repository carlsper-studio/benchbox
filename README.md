<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/banner-dark.svg" />
    <img src="./.github/readme/banner-light.svg" width="100%" alt="Benchbox. Measure the same command on two commits." />
  </picture>
</p>

<h1 align="center">Benchbox</h1>
<p align="center">Compare command runtimes across Git revisions.</p>
<p align="center">
  <a href="https://www.npmjs.com/package/benchbox">npm</a> ·
  <a href="https://github.com/carlsper-studio/benchbox/discussions">Discussions</a> ·
  <a href="./SECURITY.md">Security</a>
</p>

Benchbox runs one command against two committed versions of a Git repository. It measures elapsed time, including process startup, and reports the median for each version.

Use it when you want to check a performance claim without switching branches in your working directory. You need Node.js 20+ and Git.

## What you get

- **Separate checkouts.** Benchbox creates a detached worktree for each revision under `.worktrees/` at the root of your current checkout. When Benchbox creates this directory, it adds a local ignore file so Git skips the temporary checkouts. If the directory already exists, add `/.worktrees/benchbox-*/` to your ignore rules if needed.
- **Alternating runs.** Each revision goes first on alternate rounds to reduce the effect of run order.
- **Raw measurements.** JSON includes commit IDs, every sample in milliseconds, both medians and the percentage change.
- **Cleanup on exit.** Benchbox removes clean worktrees after a run, a command failure or Ctrl+C. If a command leaves changes or files behind, including ignored files, Benchbox keeps the checkout and prints its path.

## Try it

In a trusted repository with at least two commits, compare how long Git takes to list the tracked files. Run directly with npm.

```sh
npx benchbox compare HEAD~1 HEAD -- git ls-files
npx benchbox compare HEAD~1 HEAD --runs 7 --json -- git ls-files
```

Replace `git ls-files` with your own benchmark command. Benchbox runs the executable after `--` directly. Pipes and redirection inside the benchmark require an explicit shell. Only run code and revisions you trust. Git worktrees share your machine and its permissions.

## Read the result

The first revision is the baseline. A positive change means the second revision took longer. For a short command, startup noise can dominate the result. Inspect the individual samples before drawing conclusions.

Each revision gets five runs by default. Choose 1 to 1,000 with `--runs`. Each checkout starts with committed files and persists between rounds. Benchbox skips dependency installation, so use a self-contained benchmark and account for any caches it creates.

Even a successful build can leave both checkouts on disk. Git would normally delete ignored files during worktree removal, so Benchbox keeps any checkout that contains them. For repeated runs, have your command write disposable caches outside the checkout.

Benchbox suppresses command stdout and forwards stderr. A failing command stops the comparison. Setup and cleanup time are excluded from the samples.

Press Ctrl+C once to interrupt the command and wait for cleanup. A second interrupt forces the active command to stop. After a forced shutdown, use `git worktree list` to find any remaining checkouts. Save any output you need, clean up the files you created, then run `git worktree remove <path>` for each retained checkout.

## Contributing

Run `npm test` from a source checkout. The [contributing guide](./CONTRIBUTING.md) explains how to reproduce a problem and submit a change.

## License

[MIT](./LICENSE)
