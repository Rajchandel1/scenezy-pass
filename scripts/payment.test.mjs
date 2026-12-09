import test from 'node:test';import assert from 'node:assert/strict';import {paymentProvider,PaymentsDisabled} from '../lib/payments/index.mjs';
for(const method of ['createCheckout','verifyWebhook','refund'])test(`${method} fails closed`,async()=>{await assert.rejects(paymentProvider[method](),e=>e instanceof PaymentsDisabled&&e.status===503);});
