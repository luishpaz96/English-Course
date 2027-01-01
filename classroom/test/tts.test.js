// Runs the Python tests of the audio tool (no synthesis). Skipped where Python is not installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const python = ['python3', 'python', 'py'].find((cmd) => spawnSync(cmd, ['-c', 'import sys; sys.exit(sys.version_info < (3, 8))']).status === 0);

test('audio tool: casting, scripts and caching', { skip: !python && 'Python is not installed' }, () => {
  const run = spawnSync(python, [path.join(import.meta.dirname, '..', 'tools', 'tts', 'test_make_audio.py')], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
});
