import {isAdminEmail} from '../../../lib/admin-access.mjs';
import {validateEvent} from '../../../lib/event-validation.mjs';
import {isUUID,validateBooking} from '../../../lib/booking-validation.mjs';
import {customerReturnPath} from '../../../lib/auth-return.mjs';
import {NextResponse} from 'next/server';import {supabase} from '../../../lib/supabase.mjs';import QRCode from 'qrcode';import {paymentProvider} from '../../../lib/payments/index.mjs';
export const dynamic='force-dynamic';export const runtime='nodejs';
const fail=(message,status)=>{throw Object.assign(new Error(message),{status});};
const reply=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
async function handler(req,{params}){try{const path=(await params).path.join('/'),post=req.method==='POST';let b={};if(post){if(!process.env.APP_ORIGIN||req.headers.get('origin')!==new URL(process.env.APP_ORIGIN).origin)fail('Invalid origin',403);if(!req.headers.get('content-type')?.startsWith('application/json'))fail('JSON required',415);const raw=await req.text();if(raw.length>16000)fail('Request too large',413);try{b=JSON.parse(raw);}catch{fail('Invalid JSON',400);}if(!b||typeof b!=='object'||Array.isArray(b))fail('Invalid request',400);}
const s=await supabase();const result=async q=>{const {data,error}=await q;if(error){if(error.code==='P0001')fail(error.message,409);if(!error.code||['PGRST000','PGRST001','PGRST002','40001','40P01','53300'].includes(error.code)||error.code.startsWith('08'))fail('Scenezy is temporarily unavailable. Please try again.',503);if(error.code==='42501')fail('You do not have permission to perform this action.',403);console.error('Database operation failed',error.code);fail('Unable to complete request',400);}return data;};
if(post&&path==='oauth'){const callback=new URL('/auth/callback',process.env.APP_ORIGIN);callback.searchParams.set('portal',['partner','admin'].includes(b.portal)?b.portal:'customer');const next=customerReturnPath(b.next);const {data,error}=await s.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback.href,skipBrowserRedirect:true}});if(error)fail('Unable to sign in',400);const response=reply({url:data.url});response.cookies.set('scenezy_auth_return',next,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:600});return response;}
if(post&&path==='logout'){await s.auth.signOut();return reply({ok:true});}
if(!post&&path==='categories'){return reply(await result(s.from('event_categories').select('name').order('name')));}
if(!post&&path==='events'){return reply(await result(s.from('events').select('*,tiers(*)').eq('status','live').gt('starts_at',new Date().toISOString()).order('starts_at').limit(100)));}
if(!post&&path.startsWith('events/')){const id=path.slice(7);if(!isUUID(id))fail('Event not found',404);const event=await result(s.rpc('event_details',{p_id:id}));if(!event)fail('This event is no longer available.',404);return reply(event);}
const {data:{user}}=await s.auth.getUser();if(!user){if(!post&&path==='me')return reply(null);fail('Sign in required',401);}const profile=await result(s.from('profiles').select('id,name,role,active,city,interests').eq('id',user.id).single());if(!profile.active)fail('Account disabled',403);const access=await result(s.rpc('portal_access'));const admin=access.role==='admin'&&isAdminEmail(user);if(access.role==='admin'&&!admin)fail('Admin whitelist changed; synchronize database whitelist',403);const partner=access.partner===true;const portal=new URL(req.url).searchParams.get('portal');if(!post&&path==='me')return reply({...profile,email:user.email,role:admin?'admin':partner?'organizer':'customer',admin,partner});if(post&&path==='join-partner')return reply(await result(s.rpc('join_partner',{p_name:b.name})));if(post&&path==='approve'&&!admin)fail('Forbidden',403);if(post&&path==='create'&&!partner)fail('Forbidden',403);if(post&&path==='scan'){if(!isUUID(b.code)||!isUUID(b.event))fail('Invalid ticket or event reference',400);}
if(post&&path==='create')b=validateEvent(b);
const rpc=(name,args)=>result(s.rpc(name,args));
if(!post&&path==='staff-invitations')return reply(await rpc('my_gate_invitations',{}));
if(!post&&path==='staff-events')return reply(await rpc('staff_gate_events',{}));
if(!post&&path==='gate-staff'){if(!partner)fail('Forbidden',403);return reply(await rpc('organizer_gate_staff',{}));}
if(post&&path==='invite-staff'){if(!partner)fail('Forbidden',403);if(!isUUID(b.event)||typeof b.email!=='string')fail('Invalid invitation',400);return reply(await rpc('invite_gate_staff',{p_event:b.event,p_email:b.email}));}
if(post&&path==='accept-staff'){if(!isUUID(b.id))fail('Invalid invitation',400);return reply(await rpc('accept_gate_invitation',{p_id:b.id}));}
if(post&&path==='decline-staff'){if(!isUUID(b.id))fail('Invalid invitation',400);return reply(await rpc('decline_gate_invitation',{p_id:b.id}));}
if(post&&path==='revoke-staff'){if(!partner)fail('Forbidden',403);if(!isUUID(b.id))fail('Invalid invitation',400);return reply(await rpc('revoke_gate_staff',{p_id:b.id}));}
if(post&&path==='add-category'){if(!admin)fail('Forbidden',403);if(typeof b.name!=='string')fail('Invalid category',400);return reply(await rpc('admin_add_category',{p_name:b.name}));}
if(post&&path==='delete-category'){if(!admin)fail('Forbidden',403);if(typeof b.name!=='string')fail('Invalid category',400);return reply(await rpc('admin_delete_category',{p_name:b.name}));}
if(post&&path==='assign-category'){if(!admin)fail('Forbidden',403);if(!isUUID(b.event)||typeof b.category!=='string')fail('Invalid category assignment',400);return reply(await rpc('admin_assign_category',{p_event:b.event,p_category:b.category}));}
if(post&&path==='book')return reply(await rpc('book_free_tickets',validateBooking(b)));
if(post&&path==='profile')return reply(await rpc('update_my_profile',{p_name:b.name??null,p_city:b.city??null,p_interests:b.interests??null}));
if(!post&&path==='partner-workspace'){if(!partner)fail('Forbidden',403);return reply(await rpc('workspace_snapshot',{p_admin:false}));}
if(!post&&path==='admin-workspace'){if(!admin)fail('Forbidden',403);return reply(await rpc('workspace_snapshot',{p_admin:true}));}
if(!post&&path==='manage'){if(portal==='admin'?!admin:!partner)fail('Forbidden',403);let q=s.from('events').select('*,tiers(*)').order('created_at',{ascending:false}).limit(100);if(portal!=='admin')q=q.eq('owner',user.id);return reply(await result(q));}
if(!post&&path==='bookings')return reply(await result(s.from('bookings').select('*,tiers(name,events(name,starts_at,venue))').order('created_at',{ascending:false}).limit(100)));
if(!post&&path==='tickets'){const tickets=await rpc('my_ticket_details',{});return reply(await Promise.all(tickets.map(async t=>({...t,qr:await QRCode.toDataURL(t.code,{width:320,margin:4,errorCorrectionLevel:'M'})}))));}
if(!post&&path==='saved')return reply(await result(s.from('saved_events').select('event_id')));
if(post&&path==='save'){if(!isUUID(b.id)||typeof b.saved!=='boolean')fail('Invalid saved event',400);return reply(await result(b.saved?s.from('saved_events').upsert({user_id:user.id,event_id:b.id},{ignoreDuplicates:true}):s.from('saved_events').delete().eq('user_id',user.id).eq('event_id',b.id)));}
const actions={reserve:['reserve',{p_tier:b.tier,p_qty:b.qty,p_request:b.request}],free:['confirm_free',{p_id:b.id}],cancel:['cancel_hold',{p_id:b.id}],create:['create_event',{p_name:b.name,p_city:b.city,p_venue:b.venue,p_category:b.category,p_description:b.description,p_date:b.date,p_tiers:b.tiers}],approve:['approve_event',{p_id:b.id,p_status:b.status}],scan:['scan',{p_code:b.code,p_event:b.event}],transfer:['offer_transfer',{p_ticket:b.id,p_email:b.email}],accept:['accept_transfer',{p_secret:b.secret}],revoke:['cancel_transfer',{p_ticket:b.id}]};
if(post&&path==='checkout')return reply(await paymentProvider.createCheckout(b,user));
if(post&&path==='payment-status'){
 if(!isUUID(b.id))fail('Invalid booking reference',400);
 const owned=await result(s.from('bookings').select('id').eq('id',b.id).eq('user_id',user.id).maybeSingle());
 if(!owned)fail('Booking not found',404);
 return reply(await paymentProvider.reconcile(owned.id));
}
if(post&&path==='refund-unfulfilled'){
 if(!admin)fail('Forbidden',403);
 if(!isUUID(b.id))fail('Invalid booking reference',400);
 return reply(await paymentProvider.refund(b.id));
}
if(post&&Object.hasOwn(actions,path))return reply(await rpc(...actions[path]));fail('Not found',404);
}catch(e){if(!e.status)console.error('Request failed');return reply({error:e.status?e.message:'Internal server error'},e.status||500);}}
export const GET=handler;export const POST=handler;
