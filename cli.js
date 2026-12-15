#!/usr/bin/env node
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmdirSync, writeFileSync } from 'node:fs';
import { constants } from 'node:os';
import { join, resolve as resolvePath } from 'node:path';

// Git hooks can export paths that override the benchmark's working directory.
const gitEnv = { ...process.env, GIT_INDEX_FILE: undefined, GIT_PREFIX: undefined };
const checkoutEnv = { ...gitEnv, GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_COMMON_DIR: undefined };

const usage = 'Usage: benchbox compare <base> <candidate> [--runs N] [--json] -- <command> [args...]';
const stopSignals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const detachChild = process.platform !== 'win32';

// Run a Git command asynchronously with closed stdin so signal handlers stay responsive.
function git(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = execFile('git', args, {
      cwd, env: cwd ? checkoutEnv : gitEnv, encoding: 'utf8',
    }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout.replace(/\r?\n$/, ''));
    });
    child.stdin?.end();
  });
}

async function checkoutRoot() {
  try {
    return await git(['rev-parse', '--show-toplevel']);
  } catch {
    // Bare repositories have no checkout. Keep using their parent directory.
    return resolvePath(await git(['rev-parse', '--git-common-dir']), '..');
  }
}

async function targetFor(ref) {
  const commit = await git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']);
  return { ref, commit, samplesMs: [] };
}

function median(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}

async function compare(argv) {
  const sep = argv.indexOf('--');
  const [action, base, candidate, ...flags] = argv.slice(0, sep);
  const [command, ...args] = argv.slice(sep + 1);
  if (sep < 3 || action !== 'compare' || !command) throw new Error(usage);
  let runs = 5, json = false;
  while (flags.length) {
    const flag = flags.shift();
    if (flag === '--json') json = true;
    else if (flag === '--runs') runs = Number(flags.shift());
    else throw new Error(usage);
  }
  if (!Number.isInteger(runs) || runs < 1 || runs > 1000) throw new Error('Expected 1 to 1000 runs.');

  let activeChild, stopSignal;
  function onSignal(signal) {
    // Forward Ctrl+C to the whole benchmark group on POSIX, including subprocesses.
    const forward = stopSignal ? 'SIGKILL' : signal;
    stopSignal ??= signal;
    process.exitCode = 128 + constants.signals[stopSignal];
    if (!activeChild?.pid) return;
    try {
      if (detachChild) process.kill(-activeChild.pid, forward);
      else activeChild.kill(forward);
    } catch (error) {
      if (error.code !== 'ESRCH') console.error(error.message);
    }
  }

  function checkInterrupted() {
    if (stopSignal) throw new Error('Interrupted (' + stopSignal + ')');
  }

  async function measure(cwd) {
    checkInterrupted();
    const env = { ...checkoutEnv, PWD: cwd };
    const start = performance.now();
    activeChild = spawn(command, args, {
      cwd, env, stdio: ['ignore', 'ignore', 'inherit'], shell: false, detached: detachChild
    });
    try {
      const [status, signal] = await once(activeChild, 'exit');
      const elapsed = performance.now() - start;
      checkInterrupted();
      if (status !== 0) throw new Error(command + ' failed in ' + cwd + ' (' + (signal ?? status) + ')');
      return elapsed;
    } finally {
      activeChild = null;
    }
  }

  const paths = [];
  for (const signal of stopSignals) process.on(signal, onSignal);
  try {
    const [root, ...targets] = await Promise.all([checkoutRoot(), targetFor(base), targetFor(candidate)]);
    checkInterrupted();
    const directory = join(root, '.worktrees');
    if (mkdirSync(directory, { recursive: true })) {
      // Keep retained checkouts out of git add -A. Leave existing directories alone.
      writeFileSync(join(directory, '.gitignore'), '/.gitignore\n/benchbox-*/\n', { flag: 'wx' });
    }
    for (const target of targets) {
      checkInterrupted();
      // A failing post-checkout hook can leave a registered worktree behind.
      const path = mkdtempSync(join(directory, 'benchbox-'));
      paths.push(path);
      await git(['worktree', 'add', '--quiet', '--detach', path, target.commit]);
    }
    // Alternate order so one revision doesn't always get a warmer machine.
    for (let round = 0; round < runs; round++) {
      for (const i of round % 2 ? [1, 0] : [0, 1]) {
        targets[i].samplesMs.push(await measure(paths[i]));
      }
    }
    for (const target of targets) target.medianMs = median(target.samplesMs);
    const deltaPercent = (targets[1].medianMs / targets[0].medianMs - 1) * 100;
    if (json) console.log(JSON.stringify({ base: targets[0], candidate: targets[1], deltaPercent }));
    else {
      for (const t of targets) console.log(t.ref, t.commit.slice(0, 8), t.medianMs.toFixed(2) + ' ms median');
      console.log('Runtime change', deltaPercent.toFixed(2) + '%', '(' + runs + ' runs per revision)');
    }
  } finally {
    for (const path of paths) {
      try {
        // Before registration Git may leave just the empty directory we reserved.
        if (!existsSync(join(path, '.git'))) {
          if (existsSync(path)) rmdirSync(path);
          continue;
        }
        // Git's removal check skips ignored files. Include all untracked output.
        const files = await git(['ls-files', '--others', '--directory', '--no-empty-directory'], path);
        if (!files) {
          await git(['worktree', 'remove', path]);
          continue;
        }
      } catch {
        // Keep the checkout if either Git check fails.
      }
      console.error('Kept worktree for inspection:', path);
    }
    for (const signal of stopSignals) process.off(signal, onSignal);
  }
}

try {
  if (['--help', '-h'].includes(process.argv[2])) console.log(usage);
  else await compare(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode ??= 1;
}
