import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {isUUID, validateBooking} from '../lib/booking-validation.mjs';
import {validateEvent} from '../lib/event-validation.mjs';
import {customerReturnPath} from '../lib/auth-return.mjs';

// Execute the real route handler with external services replaced. These tests
// verify HTTP boundaries and RPC routing, not database RLS or SQL behaviour.
const source = readFileSync(new URL('../app/api/[...path]/route.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '').replace('export const dynamic=', 'const dynamic=')
  .replace('export const GET=handler;export const POST=handler;', 'globalThis.handle=handler;').replaceAll('export const ', 'const ');
const id = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
function app(options = {}) {
  const calls = [];
  const user = options.guest ? null : {id, email:'owner@example.invalid'};
  const profile = {id, name:'Test', role:'customer', active:!options.disabled};
  const access = {role: options.admin ? 'admin' : 'customer', partner:!!options.partner};
  const db = options.db || {};
  const client = {
    auth: {
      getUser:async () => ({data:{user}}),
      signOut:async () => {calls.push(['signOut']); return {error:null};},
      signInWithOAuth:async input => {calls.push(['oauth',input]);return {data:{url:'https://accounts.example.invalid/login'},error:null};}
    },
    from(table) {
      const query = {table, operations:[]};
      for (const name of ['select','eq','gt','order','limit','single','maybeSingle','upsert','delete']) {
        query[name] = (...args) => {query.operations.push([name,...args]);return query;};
      }
      query.then = (resolve, reject) => {
        calls.push(['query',table,query.operations]);
        const fallback = table === 'profiles' ? profile : table === 'bookings' ? {id} : [];
        return Promise.resolve({data:Object.hasOwn(db,table) ? db[table] : fallback,error:options.dbError || null}).then(resolve,reject);
      };
      return query;
    },
    async rpc(name,args) {
      calls.push(['rpc',name,args]);
      return {data:name==='portal_access' ? access : name==='my_ticket_details' ? [{id,code:other}] : Object.hasOwn(options,'rpcResult') ? options.rpcResult : {ok:true},error:options.rpcError || null};
    }
  };
  const context = vm.createContext({
    URL, isUUID, validateBooking, validateEvent, customerReturnPath,
    process:{env:{APP_ORIGIN:'https://scenezy.example',NODE_ENV:'production'}},
    console:{error() {}}, supabase:async () => client,
    isAdminEmail:() => options.whitelisted !== false,
    QRCode:{toDataURL:async code => 'qr:'+code},
    NextResponse:{json:(body, init={}) => ({status:init.status || 200,body,headers:init.headers,cookies:{set:(...args)=>calls.push(['cookie',...args])}})},
    paymentProvider:Object.fromEntries(['createCheckout','reconcile','refund'].map(name=>[name,async (...args)=>{calls.push(['payment',name,...args]);return {state:'pending'};}]))
  });
  vm.runInContext(source,context);
  async function request(path, body, config={}) {
    const method = config.method || (body === undefined ? 'GET' : 'POST');
    const headers = new Headers({origin:'https://scenezy.example','content-type':'application/json',...config.headers});
    return context.handle({method,headers,url:'https://scenezy.example/api/'+path,text:async()=>config.raw ?? JSON.stringify(body)}, {params:Promise.resolve({path:path.split('?')[0].split('/')})});
  }
  return {request,calls};
}

for (const [name,config,status] of [
  ['foreign origin',{headers:{origin:'https://evil.invalid'}},403],
  ['missing origin',{headers:{origin:''}},403],
  ['non-JSON',{headers:{'content-type':'text/plain'}},415],
  ['malformed JSON',{raw:'{'},400],
  ['array payload',{raw:'[]'},400],
  ['null payload',{raw:'null'},400],
  ['oversized payload',{raw:'x'.repeat(16001)},413]
]) test(`API rejects ${name} before accessing services`,async()=>{
  const a=app();assert.equal((await a.request('book',{},config)).status,status);assert.equal(a.calls.length,0);
});

test('anonymous session is null; public catalog and event details are accessible',async()=>{
  const a=app({guest:true});
  assert.equal((await a.request('me')).body,null);
  for(const route of ['events','categories','events/'+id])assert.equal((await a.request(route)).status,200);
  const query=a.calls.find(c=>c[0]==='query'&&c[1]==='events');
  assert.ok(query[2].some(c=>c[0]==='eq'&&c[1]==='status'&&c[2]==='live'));
  assert.ok(query[2].some(c=>c[0]==='gt'&&c[1]==='starts_at'));
});
test('invalid and unavailable events return 404',async()=>{
  assert.equal((await app({guest:true}).request('events/bad-id')).status,404);
  const a=app({guest:true,rpcResult:null});
  assert.equal((await a.request('events/'+id)).status,404);
});
for(const path of ['bookings','tickets','saved','partner-workspace','admin-workspace','staff-invitations','staff-events'])
  test(`guest cannot read ${path}`,async()=>assert.equal((await app({guest:true}).request(path)).status,401));
for(const path of ['book','profile','save','create','scan','transfer','accept','revoke','checkout','refund-unfulfilled'])
  test(`guest cannot mutate ${path}`,async()=>assert.equal((await app({guest:true}).request(path,{})).status,401));
test('disabled accounts cannot access private data',async()=>assert.equal((await app({disabled:true}).request('bookings')).status,403));
test('admin access requires both database role and current whitelist',async()=>{
  assert.equal((await app({admin:true,whitelisted:false}).request('me')).status,403);
  assert.equal((await app({admin:true}).request('admin-workspace')).status,200);
  assert.equal((await app().request('admin-workspace')).status,403);
});
for(const path of ['create','invite-staff','revoke-staff'])test(`customer cannot use organizer action ${path}`,async()=>{
  assert.equal((await app().request(path,{})).status,403);
});
for(const path of ['approve','add-category','delete-category','assign-category','refund-unfulfilled'])test(`customer cannot use admin action ${path}`,async()=>{
  assert.equal((await app().request(path,{})).status,403);
});

const routes = [
  ['join-partner',{name:'Studio'},'join_partner',{}, {p_name:'Studio'}],
  ['book',{tier:id,qty:2,request:other},'book_free_tickets',{}, {p_tier:id,p_qty:2,p_request:other}],
  ['profile',{name:'Buyer',city:'Ahmedabad',interests:['Music']},'update_my_profile',{}, {p_name:'Buyer',p_city:'Ahmedabad',p_interests:['Music']}],
  ['reserve',{tier:id,qty:1,request:other},'reserve',{}, {p_tier:id,p_qty:1,p_request:other}],
  ['free',{id},'confirm_free',{}, {p_id:id}],
  ['cancel',{id},'cancel_hold',{}, {p_id:id}],
  ['transfer',{id,email:'buyer@example.invalid'},'offer_transfer',{}, {p_ticket:id,p_email:'buyer@example.invalid'}],
  ['accept',{secret:'secret'},'accept_transfer',{}, {p_secret:'secret'}],
  ['revoke',{id},'cancel_transfer',{}, {p_ticket:id}],
  ['scan',{code:id,event:other},'scan',{partner:true}, {p_code:id,p_event:other}],
  ['invite-staff',{event:id,email:'staff@example.invalid'},'invite_gate_staff',{partner:true},{p_event:id,p_email:'staff@example.invalid'}],
  ['accept-staff',{id},'accept_gate_invitation',{}, {p_id:id}],
  ['decline-staff',{id},'decline_gate_invitation',{}, {p_id:id}],
  ['revoke-staff',{id},'revoke_gate_staff',{partner:true}, {p_id:id}],
  ['add-category',{name:'Music'},'admin_add_category',{admin:true}, {p_name:'Music'}],
  ['delete-category',{name:'Music'},'admin_delete_category',{admin:true}, {p_name:'Music'}],
  ['assign-category',{event:id,category:'Music'},'admin_assign_category',{admin:true}, {p_event:id,p_category:'Music'}],
  ['approve',{id,status:'live'},'approve_event',{admin:true},{p_id:id,p_status:'live'}]
];
for(const [path,body,rpc,options,args] of routes)test(`${path} sends correct authenticated RPC arguments`,async()=>{
  const a=app(options);const response=await a.request(path,body);assert.equal(response.status,200);
  assert.deepEqual(JSON.parse(JSON.stringify(a.calls.find(c=>c[0]==='rpc'&&c[1]===rpc)?.[2])),args);
});
for(const path of ['scan','accept-staff','decline-staff','invite-staff','revoke-staff','assign-category','payment-status','refund-unfulfilled'])
  test(`${path} rejects invalid identifiers`,async()=>{
    const a=app({admin:true,partner:true});assert.equal((await a.request(path,{id:'bad',code:'bad',event:'bad'})).status,400);
    assert.equal(a.calls.some(c=>c[0]==='payment'),false);
  });
test('saved events are inserted and removed for the authenticated owner only',async()=>{
  for(const saved of [true,false]){
    const a=app();assert.equal((await a.request('save',{id:other,saved})).status,200);
    const operations=a.calls.find(c=>c[0]==='query'&&c[1]==='saved_events')[2];
    if(saved)assert.equal(operations.find(c=>c[0]==='upsert')[1].user_id,id);
    else assert.ok(operations.some(c=>c[0]==='eq'&&c[1]==='user_id'&&c[2]===id));
  }
  assert.equal((await app().request('save',{id:other,saved:'true'})).status,400);
});
test('tickets receive QR data; private responses prevent caching',async()=>{
  const response=await app().request('tickets');assert.equal(response.body[0].qr,'qr:'+other);assert.equal(response.headers['Cache-Control'],'private, no-store');
});
test('payment status verifies booking ownership before provider access',async()=>{
  const a=app({db:{bookings:null}});assert.equal((await a.request('payment-status',{id})).status,404);
  assert.equal(a.calls.some(c=>c[0]==='payment'),false);
  const b=app();await b.request('payment-status',{id});
  const query=b.calls.find(c=>c[0]==='query'&&c[1]==='bookings');
  assert.ok(query[2].some(c=>c[0]==='eq'&&c[1]==='user_id'&&c[2]===id));
  assert.ok(b.calls.some(c=>c[0]==='payment'&&c[1]==='reconcile'&&c[2]===id));
});
test('checkout receives authenticated user and refund is admin restricted',async()=>{
  const a=app();await a.request('checkout',{id,phone:'9265461135',accepted:true});
  assert.equal(a.calls.find(c=>c[0]==='payment')[3].id,id);
  const b=app({admin:true});assert.equal((await b.request('refund-unfulfilled',{id})).status,200);
  assert.ok(b.calls.some(c=>c[0]==='payment'&&c[1]==='refund'));
});
test('organizer management query filters by owner; admin can review all',async()=>{
  const a=app({partner:true});await a.request('manage');
  assert.ok(a.calls.find(c=>c[0]==='query'&&c[1]==='events')[2].some(c=>c[0]==='eq'&&c[1]==='owner'&&c[2]===id));
  assert.equal((await app().request('manage?portal=admin')).status,403);
  assert.equal((await app({admin:true}).request('manage?portal=admin')).status,200);
});
for(const [code,status] of [['P0001',409],['42501',403],['PGRST000',503],['08006',503],['40001',503],['23505',400]])
  test(`database error ${code} maps to HTTP ${status}`,async()=>{
    const response=await app({guest:true,dbError:{code,message:'private database detail'}}).request('events');
    assert.equal(response.status,status);if(code!=='P0001')assert.doesNotMatch(response.body.error,/private/);
  });
test('unknown authenticated endpoint returns 404',async()=>assert.equal((await app().request('unknown')).status,404));
test('OAuth constrains portal and stores safe return path in HttpOnly cookie',async()=>{
  const a=app({guest:true});assert.equal((await a.request('oauth',{portal:'evil',next:'https://evil.invalid'})).status,200);
  const oauth=a.calls.find(c=>c[0]==='oauth')[1];assert.equal(new URL(oauth.options.redirectTo).searchParams.get('portal'),'customer');
  const cookie=a.calls.find(c=>c[0]==='cookie');assert.equal(cookie[3].httpOnly,true);assert.equal(cookie[3].secure,true);assert.equal(cookie[3].sameSite,'lax');assert.doesNotMatch(cookie[2],/evil/);
});
test('logout invokes session sign-out',async()=>{const a=app();assert.equal((await a.request('logout',{})).status,200);assert.ok(a.calls.some(c=>c[0]==='signOut'));});
