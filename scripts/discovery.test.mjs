import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({window:{}});
vm.runInContext(readFileSync(new URL('../public/original-ui/discovery.js', import.meta.url), 'utf8'), context);
const discovery = context.window.SZDiscovery;
const event = {id:1,name:'freshers party',city:'ahmedabad',available:true,category:'Parties',venue:'Hall',price:100};
test('published events match city filters regardless of capitalization or whitespace', () => {
  for (const city of ['Ahmedabad',' AHMEDABAD ','ahmedabad']) {
    assert.equal(discovery.filter([event], {city}).length, 1);
  }
  assert.equal(discovery.filter([event], {city:'Surat'}).length, 0);
  assert.equal(discovery.filter([event], {city:'All cities'}).length, 1);
});
test('discovery excludes unavailable events and respects category, search and price', () => {
  const rows = [event,{...event,id:2,available:false},{...event,id:3,price:500}];
  assert.equal(discovery.filter(rows, {city:'Ahmedabad',category:'Parties',query:' FRESHERS ',maxPrice:200}).length, 1);
  assert.equal(discovery.filter(rows, {category:'Music'}).length, 0);
  assert.equal(discovery.filter(rows, {query:'missing'}).length, 0);
  assert.equal(discovery.filter(rows, {sort:'high'})[0].id, 3);
});
test('city choices remain restricted to Ahmedabad regardless of catalog cities', () => {
  const cities = discovery.cities(['ahmedabad',' Ahmedabad ','Mumbai',' mumbai ','Surat']);
  assert.equal(cities.length, 1);
  assert.equal(cities[0], 'Ahmedabad');
  assert.equal(discovery.cities([])[0], 'Ahmedabad');
  assert.equal(discovery.cities(['Mumbai'])[0], 'Ahmedabad');
});
test('organizer category variants match the customer category buttons', () => {
  for (const category of ['party',' PARTY ','Parties & DJ']) assert.equal(discovery.category(category), 'Parties');
  assert.equal(discovery.category('live music'), 'Music');
  assert.equal(discovery.category('Navratri'), 'Garba');
  assert.equal(discovery.category('Food festivals'), 'Food festivals');
  assert.equal(discovery.category('__proto__'), '__proto__');
});
test('customer document contains no fictional passes or static event campaigns', () => {
  const html = readFileSync(new URL('../ui-documents/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /Electric(?:<br>| )Nights|After Hours|Colour Theory|All events, prices, bookings and account information are fictional/);
  assert.match(html, /id="customerPassPreview"/);
  assert.match(html, /id="customerRadar"/);
  assert.ok(html.indexOf('/original-ui/discovery.js') < html.indexOf('/original-ui/index.js'));
});
