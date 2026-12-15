import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = process.env.BENCHBOX_TEST_CLI ?? fileURLToPath(new URL('cli.js', import.meta.url));

// A developer's hooks, signing setup or exported repository must not affect fixtures.
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (key.startsWith('GIT_')) delete env[key];
}
env.GIT_CONFIG_GLOBAL = devNull;
env.GIT_CONFIG_NOSYSTEM = '1';

function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'benchbox test '));
  t.after(() => rmSync(cwd, { recursive: true }));
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trimEnd();
  git('init', '-q');
  writeFileSync(join(cwd, '.gitignore'), 'output.cache\n');
  for (const value of ['one', 'two']) {
    writeFileSync(join(cwd, 'example'), value);
    git('add', 'example', '.gitignore');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', value);
  }
  const run = (script, extraEnv) => spawnSync(process.execPath, [
    cli, 'compare', 'HEAD~1', 'HEAD', '--runs', '2', '--json', '--', process.execPath, '-e', script
  ], { cwd, env: { ...env, ...extraEnv }, encoding: 'utf8', timeout: 15000 });
  return { cwd, git, run };
}

test('alternates the two checkouts even when Git points to the caller', t => {
  const { cwd, git, run } = repository(t);
  writeFileSync(join(cwd, 'example'), 'staged');
  git('add', 'example');
  const index = join(cwd, '.git', 'index');
  const staged = readFileSync(index);
  const original = git('worktree', 'list');
  const result = run(`
    const file = require('node:fs').readFileSync(require('node:path').join(process.env.PWD, 'example'), 'utf8');
    const head = require('node:child_process').execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
    console.error(file, head.trim());
  `, { PWD: cwd, GIT_DIR: join(cwd, '.git'), GIT_WORK_TREE: cwd, GIT_INDEX_FILE: index });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readFileSync(index), staged);
  const { base, candidate, deltaPercent } = JSON.parse(result.stdout);
  assert.equal(base.commit, git('rev-parse', 'HEAD~1'));
  assert.equal(candidate.commit, git('rev-parse', 'HEAD'));
  const first = 'one ' + base.commit;
  const second = 'two ' + candidate.commit;
  assert.deepEqual(result.stderr.trim().split(/\r?\n/), [first, second, second, first]);
  for (const target of [base, candidate]) {
    const [a, b] = target.samplesMs;
    assert.equal(target.samplesMs.length, 2);
    assert.ok(a > 0 && b > 0);
    assert.equal(target.medianMs, (a + b) / 2);
  }
  assert.equal(deltaPercent, (candidate.medianMs / base.medianMs - 1) * 100);
  assert.equal(git('worktree', 'list'), original);
});

test('removes the empty directory when Git cannot register a worktree', t => {
  const { cwd, run } = repository(t);
  writeFileSync(join(cwd, '.git', 'worktrees'), 'block registration');
  const result = run('process.exit(0)');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /worktree add/);
  assert.deepEqual(readdirSync(join(cwd, '.worktrees')), ['.gitignore']);
});

test('a failed command stops the comparison and removes clean checkouts', t => {
  const { git, run } = repository(t);
  const original = git('worktree', 'list');
  const result = run('process.exit(3)');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /failed in .*\(3\)/);
  assert.equal(result.stdout, '');
  assert.equal(git('worktree', 'list'), original);
});

test('keeps ignored output even when the command succeeds', t => {
  const { git, run } = repository(t);
  const result = run(`
    const fs = require('node:fs');
    if (fs.readFileSync('example', 'utf8') === 'one') fs.writeFileSync('output.cache', 'keep');
  `);
  assert.equal(result.status, 0, result.stderr);
  const path = result.stderr.match(/Kept worktree for inspection: (.+)/)?.[1];
  assert.ok(path, result.stderr);
  assert.equal(readFileSync(join(path, 'output.cache'), 'utf8'), 'keep');
  assert.equal(git('worktree', 'list').split('\n').length, 2);
  git('add', '-A');
  assert.equal(git('status', '--porcelain'), '');
});

test('interrupting a running command cleans up without printing results', { skip: process.platform === 'win32' }, t => {
  const { git, run } = repository(t);
  const original = git('worktree', 'list');
  const result = run(`
    process.on('SIGINT', () => { console.error('child stopped'); process.exit(0); });
    process.kill(process.ppid, 'SIGINT');
    setTimeout(() => process.exit(3), 5000);
  `);
  assert.equal(result.status, 130, result.stderr);
  assert.match(result.stderr, /child stopped/);
  assert.equal(result.stdout, '');
  assert.equal(git('worktree', 'list'), original);
});
