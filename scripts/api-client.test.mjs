import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function client(fetch, timer = setTimeout) {
  const context = vm.createContext({
    fetch, AbortController, setTimeout:timer, clearTimeout,
    console:{error() {}}, window:{addEventListener() {}},
    document:{body:{},addEventListener() {},querySelectorAll:() => []},
    MutationObserver:class {observe() {}}
  });
  vm.runInContext(readFileSync(new URL('../public/original-ui/api.js', import.meta.url), 'utf8'), context);
  return context.window.SZ;
}
test('API client explains an HTML server failure without leaking response content', async () => {
  const api = client(async () => ({ok:false,status:500,json:async () => {throw Error('private server HTML');}}));
  await assert.rejects(api.api('me'), error => error.status === 500 && /trouble loading your data/.test(error.message) && !/private/.test(error.message));
});
test('API client preserves authorization errors and valid anonymous sessions', async () => {
  const denied = client(async () => ({ok:false,status:403,json:async () => ({error:'Forbidden'})}));
  await assert.rejects(denied.api('admin-workspace'), error => error.status === 403 && error.message === 'Forbidden');
  const anonymous = client(async () => ({ok:true,status:200,json:async () => null}));
  assert.equal(await anonymous.api('me'), null);
});
test('API client handles network failures and bounded request timeouts', async () => {
  const offline = client(async () => {throw Error('Failed to fetch');});
  await assert.rejects(offline.api('me'), /Check your connection/);
  const timeout = client(async (_, options) => {
    await new Promise(resolve => options.signal.addEventListener('abort', resolve));
    throw Error('Aborted');
  }, callback => setTimeout(callback, 0));
  await assert.rejects(timeout.api('me'), /taking longer than expected/);
});
