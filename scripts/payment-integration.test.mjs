import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHmac,timingSafeEqual} from 'node:crypto';
const id='11111111-1111-4111-8111-111111111111';
const user={id,email:'buyer@example.invalid'};
const source=readFileSync(new URL('../lib/payments/index.mjs',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace(/export /g,'')+'\nglobalThis.api={paymentProvider,config,availability,validSignature};';
function payments(options={}) {
  const calls=[];
  const env={CASHFREE_MODE:'sandbox',CASHFREE_APP_ID:'test-id',CASHFREE_SECRET_KEY:'test-secret',APP_ORIGIN:'https://scenezy.example',SUPABASE_SERVICE_ROLE_KEY:'test-service-role',NEXT_PUBLIC_SUPABASE_URL:'https://db.example.invalid',...options.env};
  const record={booking_id:id,mode:env.CASHFREE_MODE,amount:50000,state:'created',...options.record};
  const client={
    async rpc(name,args){calls.push(['rpc',name,args]);return {data:name==='prepare_cashfree_checkout'?{id,amount:50000,phone:'9265461135',expiry:'2030-01-01T00:00:00Z'}:{state:env.CASHFREE_MODE==='sandbox'?'sandbox_paid':'confirmed'},error:options.rpcError};},
    from(){const query={};for(const method of ['select','eq','in','update','maybeSingle'])query[method]=(...args)=>{calls.push([method,...args]);return query;};query.then=(resolve,reject)=>Promise.resolve({data:options.missingRecord?null:record,error:null}).then(resolve,reject);return query;}
  };
  const responses=options.responses?.slice() || [];
  const context=vm.createContext({createHmac,timingSafeEqual,Buffer,URL,AbortSignal,
    process:{env},console:{error(){}},createClient:()=>client,
    merchant:{policyVersion:'test-policy'},merchantReady:()=>options.merchantReady!==false,
    fetch:async (url,init)=>{calls.push(['fetch',url,init]);const response=responses.shift();if(response instanceof Error)throw response;if(!response)throw Error('Unexpected provider request');return {ok:(response.status||200)<400,status:response.status||200,json:async()=>response.body};}
  });
  vm.runInContext(source,context);return {...context.api,calls,env};
}
const order={order_id:id,order_currency:'INR',order_amount:500,order_status:'ACTIVE',payment_session_id:'session'};
const success={cf_payment_id:123,payment_status:'SUCCESS',payment_currency:'INR',payment_amount:500};
const input={id,phone:'9265461135',accepted:true};
for(const [name,env] of [
  ['missing secret',{CASHFREE_SECRET_KEY:''}],['invalid mode',{CASHFREE_MODE:'bad'}],
  ['missing database key',{SUPABASE_SERVICE_ROLE_KEY:''}],['HTTP production origin',{CASHFREE_MODE:'production',APP_ORIGIN:'http://scenezy.example'}],
  ['unapproved production',{CASHFREE_MODE:'production'}]
])test(`payments stay disabled for ${name}`,()=>assert.equal(payments({env}).availability().available,false));
test('production requires merchant approval as well as explicit live flags',()=>{
  const env={CASHFREE_MODE:'production',CASHFREE_LIVE_ENABLED:'true',CASHFREE_BUSINESS_MODEL_APPROVED:'true'};
  assert.equal(payments({env,merchantReady:false}).availability().available,false);
  assert.equal(payments({env}).availability().available,true);
});
for(const [label,change] of [['invalid booking',{id:'invalid'}],['invalid phone',{phone:'123'}],['missing consent',{accepted:false}]])
  test(`checkout rejects ${label} before database/provider calls`,async()=>{
    const p=payments();await assert.rejects(p.paymentProvider.createCheckout({...input,...change},user),e=>e.status===400);assert.equal(p.calls.length,0);
  });
test('checkout requires authenticated identity and email',async()=>{
  const p=payments();for(const identity of [null,{id}])await assert.rejects(p.paymentProvider.createCheckout(input,identity),e=>e.status===400);
});
test('new checkout uses server price, idempotency key, expiry and trusted return URL',async()=>{
  const p=payments({responses:[{status:404,body:{}},{body:order}]});
  const result=await p.paymentProvider.createCheckout({...input,amount:1},user);assert.equal(result.paymentSessionId,'session');
  const request=p.calls.filter(c=>c[0]==='fetch')[1];const body=JSON.parse(request[2].body);
  assert.equal(body.order_amount,500);assert.equal(body.order_currency,'INR');assert.equal(request[2].headers['x-idempotency-key'],id);
  assert.equal(body.order_meta.return_url,'https://scenezy.example/payment/return?order_id={order_id}');
  assert.equal(body.order_meta.notify_url,'https://scenezy.example/api/payments/webhook');assert.ok(body.order_expiry_time);
});
test('existing active checkout is reused without creating another provider order',async()=>{
  const p=payments({responses:[{body:order}]});await p.paymentProvider.createCheckout(input,user);assert.equal(p.calls.filter(c=>c[0]==='fetch').length,1);
});
for(const change of [{order_amount:1},{order_currency:'USD'},{order_id:'wrong'},{order_status:'EXPIRED'},{payment_session_id:null}])
  test(`checkout rejects inconsistent or inactive provider order ${JSON.stringify(change)}`,async()=>{
    const p=payments({responses:[{body:{...order,...change}}]});await assert.rejects(p.paymentProvider.createCheckout(input,user),e=>[409,502].includes(e.status));
  });
test('already paid checkout routes to reconciliation without new collection',async()=>{
  const p=payments({responses:[{body:{...order,order_status:'PAID'}}]});assert.equal((await p.paymentProvider.createCheckout(input,user)).paid,true);
});
test('provider connection failure gives retry guidance without leaking credentials',async()=>{
  const p=payments({responses:[Error('private secret')]});await assert.rejects(p.paymentProvider.createCheckout(input,user),e=>e.status===503&&!e.message.includes('private'));
});
test('signature binds both raw bytes and timestamp',()=>{
  const p=payments();const raw='{"amount":500}';const stamp='1700000000000';const signature=createHmac('sha256','test-secret').update(stamp+raw).digest('base64');
  assert.equal(p.validSignature(raw,stamp,signature,'test-secret'),true);
  for(const args of [[raw+' ',stamp,signature],[raw,'other',signature],[raw,stamp,'bad'],[raw,stamp,'']])assert.equal(p.validSignature(...args,'test-secret'),false);
});
test('invalid webhook is rejected before database or provider access',async()=>{
  const p=payments();await assert.rejects(p.paymentProvider.verifyWebhook('{}',new Headers()),e=>e.status===401);assert.equal(p.calls.length,0);
});
test('signed successful webhook reconciles independently through provider',async()=>{
  const p=payments({responses:[{body:{...order,order_status:'PAID'}},{body:[success]}]});
  const raw=JSON.stringify({type:'PAYMENT_SUCCESS_WEBHOOK',data:{payment:{payment_status:'SUCCESS'},order:{order_id:id}}});const timestamp='1700000000000';
  const signature=createHmac('sha256','test-secret').update(timestamp+raw).digest('base64');
  assert.equal((await p.paymentProvider.verifyWebhook(raw,new Headers({'x-webhook-timestamp':timestamp,'x-webhook-signature':signature}))).received,true);
  assert.ok(p.calls.some(c=>c[0]==='rpc'&&c[1]==='settle_cashfree_payment'));
});
for(const status of ['ACTIVE','EXPIRED'])test(`unpaid ${status} order never settles tickets`,async()=>{
  const p=payments({responses:[{body:{...order,order_status:status}}]});assert.equal((await p.paymentProvider.reconcile(id)).state,status==='ACTIVE'?'pending':'not_paid');assert.equal(p.calls.some(c=>c[1]==='settle_cashfree_payment'),false);
});
test('paid order only settles when payment amount and currency match',async()=>{
  const p=payments({responses:[{body:{...order,order_status:'PAID'}},{body:[{...success,payment_amount:1}]}]});await assert.rejects(p.paymentProvider.reconcile(id),e=>e.status===503);assert.equal(p.calls.some(c=>c[1]==='settle_cashfree_payment'),false);
});
test('sandbox reconciliation is explicitly separated from production',async()=>{
  const p=payments({responses:[{body:{...order,order_status:'PAID'}},{body:[success]}]});assert.equal((await p.paymentProvider.reconcile(id)).state,'sandbox_paid');assert.equal(p.calls.find(c=>c[1]==='settle_cashfree_payment')[2].p_mode,'sandbox');
});
test('duplicate reconciliation returns stored terminal state without provider calls',async()=>{
  const p=payments({record:{state:'confirmed'}});assert.equal((await p.paymentProvider.reconcile(id)).state,'confirmed');assert.equal(p.calls.some(c=>c[0]==='fetch'),false);
});
test('cross-environment and nonexistent payment records cannot reconcile',async()=>{
  for(const options of [{record:{mode:'production'}},{missingRecord:true}])await assert.rejects(payments(options).paymentProvider.reconcile(id),e=>e.status===404);
});
test('fulfilled orders cannot use unfulfilled-refund operation',async()=>{
  const p=payments({record:{state:'confirmed'}});await assert.rejects(p.paymentProvider.refund(id),e=>e.status===409);assert.equal(p.calls.some(c=>c[0]==='fetch'),false);
});
for(const [provider,state] of [['SUCCESS','refunded'],['PENDING','refund_pending'],['FAILED','refund_required']])test(`refund ${provider} persists ${state}`,async()=>{
  const refund={refund_id:'refund_'+id,refund_amount:500,refund_status:provider};
  const p=payments({record:{state:'refund_required'},responses:[{status:404,body:{}},{body:refund}]});
  assert.equal((await p.paymentProvider.refund(id)).state,state);assert.equal(p.calls.find(c=>c[0]==='update')[1].state,state);
  const req=p.calls.filter(c=>c[0]==='fetch')[1];assert.equal(req[2].headers['x-idempotency-key'],id);
});
test('refund with mismatched amount cannot update ledger',async()=>{
  const p=payments({record:{state:'refund_required'},responses:[{body:{refund_id:'refund_'+id,refund_amount:1,refund_status:'SUCCESS'}}]});
  await assert.rejects(p.paymentProvider.refund(id),e=>e.status===409);assert.equal(p.calls.some(c=>c[0]==='update'),false);
});
