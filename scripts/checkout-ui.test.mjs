import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const id='11111111-1111-4111-8111-111111111111';
function checkout(options={}) {
  const calls=[];const elements={checkoutPhone:{value:options.phone??'9265461135'},checkoutConsent:{checked:options.accepted??true}};
  const window={Cashfree:config=>{calls.push(['sdk',config]);return {checkout:async args=>{calls.push(['pay',args]);return options.sdkResult || {};}};}};
  const context=vm.createContext({window,document:{getElementById:key=>elements[key]},setTimeout,clearTimeout,
    SZ:{api:async (...args)=>{calls.push(['api',...args]);return options.order||{orderId:id,paymentSessionId:'session',mode:'sandbox'};}},
    location:{assign:url=>calls.push(['redirect',url])}
  });
  vm.runInContext(readFileSync(new URL('../public/original-ui/checkout.js',import.meta.url),'utf8'),context);
  return {api:window.ScenezyCheckout,calls};
}
for(const phone of ['','123','1234567890','92654611350','<script>'])test(`checkout UI rejects invalid phone ${phone}`,()=>assert.throws(()=>checkout({phone}).api.details(),/10-digit/));
test('checkout UI requires policy consent and trims valid phone',()=>{
  assert.throws(()=>checkout({accepted:false}).api.details(),/accept/);
  assert.equal(checkout({phone:' 9265461135 '}).api.details().phone,'9265461135');
});
test('checkout sends consent and booking reference and opens sandbox hosted SDK',async()=>{
  const c=checkout();await c.api.pay({id},'9265461135',true);
  assert.equal(c.calls[0][1],'checkout');assert.equal(c.calls[0][2].id,id);assert.equal(c.calls[0][2].accepted,true);
  assert.equal(c.calls[1][1].mode,'sandbox');assert.equal(c.calls[2][1].paymentSessionId,'session');assert.equal(c.calls[2][1].redirectTarget,'_self');
});
test('already paid order navigates to status without opening collection',async()=>{
  const c=checkout({order:{paid:true,orderId:id}});await c.api.pay({id},'9265461135',true);
  assert.ok(c.calls.some(c=>c[0]==='redirect'&&c[1].includes(id)));assert.equal(c.calls.some(c=>c[0]==='pay'),false);
});
test('SDK payment errors are shown to caller',async()=>{
  await assert.rejects(checkout({sdkResult:{error:{message:'Payment cancelled'}}}).api.pay({id},'9265461135',true),/Payment cancelled/);
});

async function paymentReturn(options={}) {
  const elements=Object.fromEntries(['paymentHeading','paymentMessage','paymentReference','paymentRefresh'].map(k=>[k,{textContent:'',disabled:false,hidden:false,addEventListener(){}}]));
  let calls=0;
  const context=vm.createContext({URLSearchParams,AbortSignal,location:{search:options.search??'?order_id='+id},document:{getElementById:k=>elements[k]},
    fetch:async()=>{calls++;if(options.error)throw Error('Offline');return {status:options.status||200,ok:!options.status||options.status<400,json:async()=>({state:options.state,error:'Not found'})};}
  });
  vm.runInContext(readFileSync(new URL('../public/original-ui/payment-return.js',import.meta.url),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));return {elements,calls};
}
for(const [state,heading] of [['confirmed','Payment successful'],['sandbox_paid','Test payment successful'],['pending','Payment pending'],['not_paid','Payment not confirmed'],['refund_required','Refund required'],['refund_pending','Refund processing'],['refunded','Refund completed'],['unknown','Payment under review']])
  test(`payment return renders ${state} truthfully`,async()=>{
    const r=await paymentReturn({state});assert.equal(r.elements.paymentHeading.textContent,heading);assert.equal(r.elements.paymentRefresh.disabled,false);
    if(state==='sandbox_paid')assert.match(r.elements.paymentMessage.textContent,/No real payment or valid admission ticket/);
  });
test('invalid return reference never calls verification endpoint',async()=>{
  const r=await paymentReturn({search:'?order_id=invalid'});assert.equal(r.calls,0);assert.equal(r.elements.paymentRefresh.hidden,true);
});
test('signed-out return requires login instead of reporting payment failure',async()=>assert.equal((await paymentReturn({status:401})).elements.paymentHeading.textContent,'Sign in required'));
test('verification network failure warns against duplicate payment and allows retry',async()=>{
  const r=await paymentReturn({error:true});assert.match(r.elements.paymentMessage.textContent,/Do not make a duplicate payment/);assert.equal(r.elements.paymentRefresh.disabled,false);
});
