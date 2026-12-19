import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../next.config.mjs';

test('development and production never share generated Next.js files', () => {
  assert.equal(config('phase-development-server').distDir, '.next-dev');
  assert.equal(config('phase-production-build').distDir, '.next');
  assert.equal(config('phase-production-server').distDir, '.next');
});

test('security headers permit the same-origin gate scanner camera', async () => {
  const rules = await config('phase-production-server').headers();
  const headers = rules.find(rule => rule.source === '/:path*').headers;
  assert.match(headers.find(header => header.key === 'Permissions-Policy').value, /camera=\(self\)/);
  assert.equal(headers.find(header => header.key === 'X-Frame-Options').value, 'DENY');
});
