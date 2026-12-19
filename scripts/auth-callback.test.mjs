import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {customerReturnPath} from '../lib/auth-return.mjs';
const source=readFileSync(new URL('../app/auth/callback/route.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace('export async function GET','async function GET')+'\nglobalThis.callback=GET;';
async function callback({portal='customer',code='test',next='/',error=false,origin='https://scenezy.example'}={}){
  const calls=[];const context=vm.createContext({URL,Response,customerReturnPath,process:{env:{APP_ORIGIN:origin}},
    cookies:async()=>({get:()=>({value:next})}),supabase:async()=>({auth:{exchangeCodeForSession:async value=>{calls.push(['exchange',value]);return {error:error?Error('invalid'):null};}}}),
    NextResponse:{redirect:url=>({url:url.href,cookies:{delete:key=>calls.push(['delete',key])}})}
  });vm.runInContext(source,context);
  return {result:await context.callback({url:`https://scenezy.example/auth/callback?portal=${portal}${code?'&code='+code:''}`}),calls};
}
for(const [portal,target] of [['customer','/'],['partner','/partner/dashboard'],['admin','/admin/dashboard']])test(`OAuth ${portal} callback selects correct destination and clears return cookie`,async()=>{
  const {result,calls}=await callback({portal});assert.equal(new URL(result.url).pathname,target);assert.ok(calls.some(c=>c[0]==='delete'&&c[1]==='scenezy_auth_return'));
});
test('failed code exchange returns a recoverable login error',async()=>{
  const {result}=await callback({portal:'partner',error:true});const url=new URL(result.url);assert.equal(url.pathname,'/partner');assert.equal(url.searchParams.get('auth'),'failed');
});
test('missing authorization code never exchanges session',async()=>{
  const {result,calls}=await callback({code:''});assert.equal(calls.some(c=>c[0]==='exchange'),false);assert.equal(new URL(result.url).searchParams.get('auth'),'failed');
});
test('external return-cookie URL cannot redirect off-site',async()=>{
  const {result}=await callback({next:'https://evil.invalid'});assert.equal(new URL(result.url).origin,'https://scenezy.example');
});
test('missing configured origin returns 503',async()=>assert.equal((await callback({origin:''})).result.status,503));
