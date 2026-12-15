import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const context=vm.createContext({window:{},setTimeout,clearTimeout});
vm.runInContext(readFileSync(new URL('../public/original-ui/saved-store.js',import.meta.url),'utf8'),context);
const Store=context.window.ScenezySavedStore;
const storage=()=>{const values=new Map();return {getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};};
const create=(options={})=>new Store({storage:storage(),api:async()=>{},debounce:60000,...options});

test('save and unsave update immediately, persist locally, and never wait for the API',async()=>{
  const calls=[],disk=storage();const store=create({storage:disk,api:async(...args)=>calls.push(args)});
  store.reconcile('customer',[]);let updates=0;store.subscribe(()=>updates++);
  assert.equal(store.toggle('event'),true);assert.equal(store.has('event'),true);assert.equal(calls.length,0);assert.equal(updates,1);
  const restored=create({storage:disk});restored.reconcile('customer');assert.equal(restored.has('event'),true);restored.dispose();
  await store.flush();assert.equal(calls.length,1);assert.equal(calls[0][1].saved,true);
  store.toggle('event');assert.equal(store.has('event'),false);await store.flush();assert.equal(calls[1][1].saved,false);store.dispose();
});
test('rapid toggles during an in-flight save finish with the latest desired state',async()=>{
  const calls=[];let finish;const store=create({api:async(_,body)=>{calls.push(body.saved);if(calls.length===1)await new Promise(resolve=>finish=resolve);}});
  store.reconcile('customer',[]);store.toggle('event');const writing=store.flush();store.toggle('event');finish();await writing;
  assert.equal(store.has('event'),false);assert.deepEqual(calls,[true,false]);assert.equal(store.pending.size,0);store.dispose();
});
test('network failures keep optimistic saves queued for a later retry',async()=>{
  let offline=true;const messages=[];const store=create({onError:message=>messages.push(message),api:async()=>{if(offline)throw Error('Offline');}});
  store.reconcile('customer',[]);store.toggle('event');await store.flush();assert.equal(store.has('event'),true);assert.equal(store.pending.size,1);assert.equal(messages.length,1);
  offline=false;await store.flush();assert.equal(store.pending.size,0);assert.equal(store.has('event'),true);store.dispose();
});
test('permanent server rejection rolls back only the failed change',async()=>{
  const store=create({api:async()=>{throw Object.assign(Error('Forbidden'),{status:403});}});store.reconcile('customer',[]);store.toggle('event');await store.flush();assert.equal(store.has('event'),false);assert.equal(store.pending.size,0);store.dispose();
});
test('guest favorites migrate after sign-in and other accounts remain isolated',async()=>{
  const disk=storage(),store=create({storage:disk});store.toggle('guest-event');store.reconcile('first',[]);assert.equal(store.has('guest-event'),true);await store.flush();
  store.reconcile('second',[]);assert.equal(store.has('guest-event'),false);store.reconcile('first');assert.equal(store.has('guest-event'),true);store.dispose();
});
test('favorites still work if localStorage is unavailable',()=>{
  const store=create({storage:{getItem(){throw Error('Disabled');},setItem(){throw Error('Disabled');}}});assert.equal(store.toggle('event'),true);assert.equal(store.has('event'),true);store.dispose();
});
test('a delayed server snapshot cannot undo a newer optimistic save',async()=>{
  const store=create();store.reconcile('customer',[]);const revision=store.revision;
  store.toggle('event');await store.flush();store.reconcile('customer',[],revision);
  assert.equal(store.has('event'),true);store.dispose();
});
test('a rejected unsave restores the server baseline after an account switch',async()=>{
  const store=create({api:async()=>{throw Object.assign(Error('Forbidden'),{status:403});}});
  store.reconcile('first',['event']);store.reconcile('second',[]);store.reconcile('first');
  store.toggle('event');await store.flush();assert.equal(store.has('event'),true);store.dispose();
});
