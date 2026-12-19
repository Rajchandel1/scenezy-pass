import test from 'node:test';
import assert from 'node:assert/strict';
import {originalUI} from '../lib/original-ui.mjs';
import {renderPolicy} from '../lib/policies.mjs';
const slugs=['about-us','privacy-policy','terms-and-conditions','refund-policy','shipping-policy','contact-us'];
for(const name of ['index','event'])test(`${name} response includes public legal links without login or JavaScript`,async()=>{
  const response=await originalUI(name);assert.equal(response.status,200);assert.match(response.headers.get('Content-Type'),/text\/html/);
  const html=await response.text();for(const slug of slugs)assert.ok(html.includes(`href="/${slug}"`));
  assert.equal((html.match(/class="sz-legal-footer"/g)||[]).length,1);
});
for(const slug of slugs)test(`${slug} renders a complete public policy document`,()=>{
  const html=renderPolicy(slug);assert.match(html,/<!doctype html>/i);assert.match(html,/<h1>/);assert.doesNotMatch(html,/undefined|null/);
});
test('unknown documents and policy slugs return no private content',async()=>{
  assert.equal((await originalUI('../.env.local')).status,404);assert.equal(renderPolicy('__proto__'),null);assert.equal(renderPolicy('unknown'),null);
});
test('refund and delivery policies describe method and fulfilment',()=>{
  assert.match(renderPolicy('refund-policy'),/original payment method/);assert.match(renderPolicy('refund-policy'),/5 business days/);
  assert.match(renderPolicy('shipping-policy'),/do not require any physical shipping/);assert.match(renderPolicy('shipping-policy'),/My Passes/);
});
