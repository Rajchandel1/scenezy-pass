import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

// Exercise a real Next production server. No login, database writes or payments.
const socket=createServer();
await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
const origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,[fileURLToPath(new URL('../node_modules/next/dist/bin/next',import.meta.url)),'start','--hostname','127.0.0.1','--port',String(port)],{
  cwd:fileURLToPath(new URL('..',import.meta.url)),windowsHide:true,
  env:{...process.env,APP_ORIGIN:origin,CASHFREE_MODE:'',CASHFREE_APP_ID:'',CASHFREE_SECRET_KEY:''},stdio:['ignore','pipe','pipe']
});
let output='';server.stdout.on('data',chunk=>{output=(output+chunk).slice(-4000);});server.stderr.on('data',chunk=>{output=(output+chunk).slice(-4000);});
let exited=false;server.on('exit',()=>{exited=true;});
server.on('error',error=>{console.error('Production server failed:',error.message);});
const get=(path,options={})=>fetch(origin+path,{redirect:'manual',signal:AbortSignal.timeout(15000),...options});
try {
  let ready=false;
  for(let attempt=0;attempt<80&&!exited;attempt++){
    if(/Ready in/.test(output)){ready=true;break;}await delay(250);
  }
  assert.ok(ready,'Production server must become ready');
  for(const path of ['/','/partner','/admin','/partner/dashboard','/admin/dashboard','/events/11111111-1111-4111-8111-111111111111','/payment/return','/about-us','/privacy-policy','/terms-and-conditions','/refund-policy','/shipping-policy','/contact-us']){
    const response=await get(path);assert.equal(response.status,200,path);
    assert.match(response.headers.get('content-type'),/text\/html/,path);
    assert.equal(response.headers.get('x-frame-options'),'DENY');
    assert.match(response.headers.get('permissions-policy'),/camera=\(self\)/);
    const html=await response.text();if(path==='/')assert.ok(html.includes('href="/contact-us"'));
    console.log(`PASS: GET ${path}`);
  }
  assert.equal((await get('/nonexistent-policy')).status,404);console.log('PASS: unknown policy returns 404');
  const availability=await get('/api/payments/availability');assert.equal(availability.status,200);assert.equal((await availability.json()).available,false);console.log('PASS: unconfigured payments remain disabled');
  const denied=await get('/api/book',{method:'POST',headers:{origin:'https://evil.invalid','content-type':'application/json'},body:'{}'});
  assert.equal(denied.status,403);console.log('PASS: cross-origin mutation denied');
  const invalid=await get('/api/book',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{'});
  assert.equal(invalid.status,400);console.log('PASS: invalid JSON denied');
  const webhook=await get('/api/payments/webhook',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.equal(webhook.status,503);console.log('PASS: webhook fails closed without credentials');
  const callback=await get('/auth/callback');assert.ok([302,307].includes(callback.status));
  const destination=new URL(callback.headers.get('location'));assert.equal(destination.origin,origin);assert.equal(destination.searchParams.get('auth'),'failed');console.log('PASS: missing OAuth code returns same-origin login error');
  console.log('Production smoke checks passed. Authenticated browser flows and live services are separate checks.');
} finally {
  if(!exited){server.kill();await Promise.race([new Promise(resolve=>server.once('exit',resolve)),delay(5000)]);}
}
