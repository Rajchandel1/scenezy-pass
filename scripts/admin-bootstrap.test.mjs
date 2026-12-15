import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

async function admin(api) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {innerHTML:'',textContent:'',hidden:true,disabled:false,
      classList:{toggle() {}},style:{},addEventListener() {},querySelector:() => element('child-'+id),querySelectorAll:() => [],insertAdjacentHTML(_, html) {this.innerHTML += html;}});
    return elements.get(id);
  };
  let ready = 0;
  const context = vm.createContext({
    SZ:{api,ready() {ready++;}},
    document:{getElementById:element,querySelector:() => element('avatar'),addEventListener() {},body:{style:{}}},
    window:{scrollTo() {}},setTimeout,clearTimeout,console
  });
  vm.runInContext(readFileSync(new URL('../public/original-ui/categories.js', import.meta.url), 'utf8'), context);
  context.ScenezyCategories = context.window.ScenezyCategories;
  vm.runInContext(readFileSync(new URL('../public/original-ui/admin.js', import.meta.url), 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  return {context,elements,ready:() => ready};
}
test('admin retains its branded shell and retry action when the API fails', async () => {
  let failing = true;
  const app = await admin(async () => {if (failing) throw Error('Server unavailable');return null;});
  assert.match(app.elements.get('sidebar').innerHTML, /Protected workspace/);
  assert.match(app.elements.get('mobileBrand').innerHTML, /scenezy/);
  assert.match(app.elements.get('content').innerHTML, /admin-access-card/);
  assert.match(app.elements.get('content').innerHTML, /Try again/);
  assert.match(app.elements.get('content').innerHTML, /Let&#39;s reconnect/);
  assert.equal(app.ready(), 1);
  failing = false;
  await app.context.start();
  assert.match(app.elements.get('content').innerHTML, /Continue with Google/);
  assert.doesNotMatch(app.elements.get('content').innerHTML, /Try again/);
});
test('non-admin accounts get a styled access gate without workspace requests', async () => {
  const calls = [];
  const app = await admin(async path => {calls.push(path);return {admin:false};});
  assert.deepEqual(calls, ['me']);
  assert.match(app.elements.get('content').innerHTML, /Switch Google account/);
  assert.match(app.elements.get('content').innerHTML, /admin-access-card/);
});
test('authorized admins load real workspace data and navigation', async () => {
  const calls = [];
  const app = await admin(async path => {
    calls.push(path);
    if (path === 'categories') return [{name:'Music'},{name:'Comedy'}];
    return path === 'me' ? {admin:true} : {events:[],organizations:[],customers:[],bookings:[],audit:[],totals:{amount:0}};
  });
  assert.deepEqual(calls, ['me','admin-workspace','categories']);
  assert.equal(app.elements.get('adminConnection').textContent, 'Connected');
  assert.match(app.elements.get('child-sidebar').innerHTML, /Sign out/);
  assert.match(app.elements.get('content').innerHTML, /Everything in sight/);
  assert.doesNotMatch(app.elements.get('content').innerHTML, /Let&#39;s reconnect/);
});
