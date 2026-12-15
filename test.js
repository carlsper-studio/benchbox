import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('compares committed versions and cleans up even on a command failure', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'benchbox-test-'));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  git('init', '-q');
  for (const value of ['one', 'two']) {
    writeFileSync(join(cwd, 'example'), value);
    git('add', 'example');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', value);
  }
  const original = git('worktree', 'list');
  const run = script => execFileSync(process.execPath, [
    fileURLToPath(new URL('cli.js', import.meta.url)), 'compare', 'HEAD~1', 'HEAD',
    '--runs', '2', '--json', '--', process.execPath, '-e', script
  ], { cwd, stdio: 'pipe' });
  const result = JSON.parse(run('require("node:fs").accessSync("example")'));
  assert.equal(result.base.commit, git('rev-parse', 'HEAD~1').trim());
  assert.equal(result.candidate.samplesMs.length, 2);
  assert.ok(result.base.medianMs > 0);
  assert.throws(() => run('process.exit(3)'), /failed in/);
  assert.equal(git('worktree', 'list'), original);
});
