import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('organizer create buttons open the live form without calling document.createEvent', () => {
  const script = readFileSync(new URL('../public/original-ui/organizer.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../ui-documents/organizer.html', import.meta.url), 'utf8');
  const start = script.indexOf('\nopenScenezyEvent=function');
  const end = script.indexOf('\nfunction addTier', start);
  assert.ok(start >= 0 && end > start, 'live event composer exists');

  const dialogs = [];
  const context = vm.createContext({
    sheet: (title, content) => dialogs.push({title, content}),
    organizerCategories:['Music','Comedy'],categoryLoadError:'',
    ScenezyCategories:{label:name=>name},esc:value=>String(value),
    document: {createEvent() {assert.fail('native document.createEvent must not be called');}}
  });
  context.window = context;
  vm.runInContext(script.slice(start, end), context);

  // Inline browser handlers resolve names on Document before Window.
  const handlers = [...html.matchAll(/onclick="([^"]*openScenezyEvent\(\)[^"]*)"/g)];
  assert.equal(handlers.length, 2, 'overview and events buttons are both wired');
  for (const [, handler] of handlers) {
    vm.runInContext(`with (document) { ${handler} }`, context);
    const dialog = dialogs.at(-1);
    assert.equal(dialog.title, 'Create an event');
    assert.match(dialog.content, /id="ecity"/);
    assert.match(dialog.content, /id="tierFields"/);
    assert.match(dialog.content, /id="ecategory"/);
    assert.match(dialog.content, /<option value="Music">Music<\/option>/);
    assert.match(dialog.content, /<option value="Comedy">Comedy<\/option>/);
    assert.doesNotMatch(dialog.content, /<option value="Unknown">/);
    assert.ok(dialog.content.indexOf('id="spAddTier"') > dialog.content.indexOf('id="tierFields"'), 'Add ticket tier button follows the ticket tier fields');
    assert.match(dialog.content, /Submit for review/);
    assert.match(dialog.content, /type="datetime-local" min="\d{4}-\d{2}-\d{2}T\d{2}:\d{2}"/);
  }
  assert.equal(dialogs.length, 2);
});

test('organizer rejects a past start time before making a create request', () => {
  const script = readFileSync(new URL('../public/original-ui/organizer.js', import.meta.url), 'utf8');
  const start = script.indexOf('\nsaveEvent=function');
  const end = script.indexOf('\neditEvent=', start);
  let message, reported = false;
  const dateInput = {value:'2020-01-01T12:00',setCustomValidity(value) {message = value;},reportValidity() {reported = true;}};
  const context = vm.createContext({$: () => dateInput, task() {assert.fail('invalid date must not submit');}});
  vm.runInContext(script.slice(start, end), context);
  context.saveEvent({preventDefault() {}});
  assert.match(message, /in the future/);
  assert.equal(reported, true);
});

test('organizer submits valid future events with local time converted to ISO and price to paise', async () => {
  const script = readFileSync(new URL('../public/original-ui/organizer.js', import.meta.url), 'utf8');
  const start = script.indexOf('\nsaveEvent=function');
  const end = script.indexOf('\neditEvent=', start);
  const date = new Date(Date.now() + 86400000).toISOString().slice(0,16);
  const inputs = Object.fromEntries(Object.entries({edate:date,ename:'Night out',ecity:'Ahmedabad',evenue:'Hall',ecategory:'Music',edesc:''}).map(([key,value]) => [key,{value,setCustomValidity() {}}]));
  let request, pending;
  const context = vm.createContext({
    $: id => inputs[id],
    document: {querySelectorAll: () => [{querySelector: selector => ({value:({'.tier-name':'General','.tier-price':'199.50','.tier-cap':'100'})[selector]})}]},
    task: fn => {pending = fn();},
    SZ: {api: async (path, body) => {request = {path,body};}},
    closeSheet() {},refresh: async () => {},go() {},toast() {}
  });
  vm.runInContext(script.slice(start, end), context);
  context.saveEvent({preventDefault() {},target:{reportValidity: () => true}});
  await pending;
  assert.equal(request.path, 'create');
  assert.equal(request.body.date, new Date(date).toISOString());
  assert.equal(request.body.tiers[0].price, 19950);
  assert.equal(request.body.tiers[0].capacity, 100);
});
