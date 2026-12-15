import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBooking} from '../lib/booking-validation.mjs';
import {customerReturnPath} from '../lib/auth-return.mjs';
const id='94d9c04b-6c43-4aab-891a-63e79ca4bd36';
test('bookings require server-validated tier, quantity and idempotency key',()=>{
  assert.deepEqual(validateBooking({tier:id,qty:2,request:id}),{p_tier:id,p_qty:2,p_request:id});
  for(const body of [{tier:id,qty:0,request:id},{tier:id,qty:11,request:id},{tier:id,qty:1.5,request:id},{tier:id,qty:'2',request:id},{tier:'invalid',qty:1,request:id},{tier:id,qty:1}])assert.throws(()=>validateBooking(body),error=>error.status===400);
});
test('OAuth returns only to a validated local event page',()=>{
  assert.equal(customerReturnPath('/events/'+id),'/events/'+id);
  for(const value of ['https://evil.example','//evil.example','/events/../../admin','/admin','/events/'+id+'?redirect=evil',null])assert.equal(customerReturnPath(value),'/');
});
