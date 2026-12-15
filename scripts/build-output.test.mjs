import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../next.config.mjs';

test('development and production never share generated Next.js files', () => {
  assert.equal(config('phase-development-server').distDir, '.next-dev');
  assert.equal(config('phase-production-build').distDir, '.next');
  assert.equal(config('phase-production-server').distDir, '.next');
});
