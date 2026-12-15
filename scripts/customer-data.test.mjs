import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/original-ui/index.js', import.meta.url), 'utf8');
const start = source.indexOf('function refreshLive(){');
const end = source.indexOf('\nasync function refreshCatalog(){', start);
assert.ok(start >= 0 && end > start, 'Customer account refresh implementation must exist');
const refresh = source.slice(start, end);
async function customer(api) {
  const context = vm.createContext({
    SZ:{api},accountRefresh:null,sessionLoadError:'',bookingLoadError:'',ticketLoadError:'',currentUser:null,liveRows:[],ticketRows:[],bookingRows:[],events:[],cats:[],city:'Ahmedabad',
    catalogState:'loading',catalogError:'',saved:new Set(),bookings:[],profileData:{},
    adaptEvent: row => ({...row,available:true,category:'Parties'}),uiId: id => id,
    render() {},$: () => ({textContent:''}),document:{querySelector:() => null}
  });
  vm.runInContext(refresh, context);
  await context.refreshLive();
  return context;
}
const event = {id:'real-event',name:'freshers party',city:'ahmedabad'};
test('public events remain available if session lookup fails', async () => {
  const page = await customer(async path => {
    if (path === 'me') throw Error('Session unavailable');
    return [event];
  });
  assert.equal(page.events[0].name, 'freshers party');
  assert.equal(page.catalogState, 'ready');
  assert.equal(page.currentUser, null);
});
test('account data failures do not hide the public event listing', async () => {
  const page = await customer(async path => {
    if (path === 'me') return {name:'Customer'};
    if (path === 'events') return [event];
    throw Error('Account data unavailable');
  });
  assert.equal(page.events[0].name, 'freshers party');
  assert.equal(page.ticketRows.length, 0);
  assert.equal(page.catalogState, 'ready');
});
test('catalog errors produce an empty error state instead of demo events', async () => {
  const page = await customer(async path => {
    if (path === 'me') return null;
    throw Error('Events unavailable');
  });
  assert.equal(page.events.length, 0);
  assert.equal(page.catalogState, 'error');
  assert.equal(page.catalogError, 'Events unavailable');
});
