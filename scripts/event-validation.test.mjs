import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEvent} from '../lib/event-validation.mjs';

const now = Date.parse('2026-12-13T06:00:00Z');
const valid = () => ({name:' Night out ',city:'Ahmedabad',venue:'Hall',category:'Music',date:'2026-12-14T19:30:00+05:30',tiers:[{name:' General ',price:0,capacity:100}]});
test('valid future events normalize names and preserve the selected instant', () => {
  const event = validateEvent(valid(), now);
  assert.equal(event.name, 'Night out');
  assert.equal(event.date, '2026-12-14T14:00:00.000Z');
  assert.deepEqual(event.tiers, [{name:'General',price:0,capacity:100}]);
});
test('past, current and missing dates return actionable validation errors', () => {
  for (const date of ['2026-12-12T00:00:00Z',new Date(now).toISOString()]) {
    assert.throws(() => validateEvent({...valid(),date}, now), error => error.status === 400 && /in the future/.test(error.message));
  }
  for (const date of [undefined, null, '', 'invalid']) {
    assert.throws(() => validateEvent({...valid(),date}, now), /valid event date/);
  }
});
test('invalid and duplicate ticket tiers are rejected before the database call', () => {
  for (const tiers of [undefined, {}, [], Array.from({length:21}, () => valid().tiers[0])]) {
    assert.throws(() => validateEvent({...valid(),tiers}, now), /between 1 and 20/);
  }
  assert.throws(() => validateEvent({...valid(),tiers:[{name:'General',price:0,capacity:10},{name:' General ',price:0,capacity:10}]}, now), /unique name/);
  for (const tier of [{name:'',price:0,capacity:10},{name:'General',price:-1,capacity:10},{name:'General',price:1.5,capacity:10},{name:'General',price:0,capacity:0}]) {
    assert.throws(() => validateEvent({...valid(),tiers:[tier]}, now), error => error.status === 400);
  }
});
test('required event fields cannot contain only whitespace', () => {
  for (const key of ['name','city','venue','category']) assert.throws(() => validateEvent({...valid(),[key]:'   '}, now), error => error.status === 400);
});
