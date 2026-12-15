#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

const usage = 'Usage: benchbox compare <base> <candidate> [--runs N] [--json] -- <command> [args...]';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();

function measure(cwd, command, args) {
  const start = performance.now();
  const result = spawnSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' failed in ' + cwd + ' (' + (result.signal ?? result.status) + ')');
  return performance.now() - start;
}

function median(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}

function compare(argv) {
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

  const root = git('rev-parse', '--path-format=absolute', '--git-common-dir');
  const targets = [base, candidate].map(ref => ({
    ref, commit: git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}'), samplesMs: []
  }));
  const paths = [];
  try {
    for (const target of targets) {
      const path = join(root, '..', '.worktrees', 'benchbox-' + randomUUID());
      git('worktree', 'add', '--quiet', '--detach', path, target.commit);
      paths.push(path);
    }
    // Alternate order so one revision doesn't always get a warmer machine.
    for (let round = 0; round < runs; round++) {
      for (const i of round % 2 ? [1, 0] : [0, 1]) {
        targets[i].samplesMs.push(measure(paths[i], command, args));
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
      try { git('worktree', 'remove', path); }
      catch { console.error('Kept worktree for inspection:', path); }
    }
  }
}

try {
  if (['--help', '-h'].includes(process.argv[2])) console.log(usage);
  else compare(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
