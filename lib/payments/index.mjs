import {createHmac,timingSafeEqual} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {merchant,merchantReady} from '../merchant.mjs';

export class PaymentsDisabled extends Error {
  constructor(){super('Online payments are not configured. No money has been collected.');this.status=503;}
}

const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function config(accepting=false){
  const mode=process.env.CASHFREE_MODE;
  const id=process.env.CASHFREE_APP_ID;
  const secret=process.env.CASHFREE_SECRET_KEY;
  if(!['sandbox','production'].includes(mode)||!id||!secret||!process.env.APP_ORIGIN||!process.env.SUPABASE_SERVICE_ROLE_KEY||!process.env.NEXT_PUBLIC_SUPABASE_URL)throw new PaymentsDisabled();
  const origin=new URL(process.env.APP_ORIGIN);
  if(mode==='production'&&origin.protocol!=='https:')throw new PaymentsDisabled();
  if(accepting&&mode==='production'&&(!merchantReady()||process.env.CASHFREE_LIVE_ENABLED!=='true'||process.env.CASHFREE_BUSINESS_MODEL_APPROVED!=='true'))throw new PaymentsDisabled();
  return {mode,id,secret,origin:origin.origin,base:mode==='production'?'https://api.cashfree.com/pg':'https://sandbox.cashfree.com/pg'};
}

export function availability(){
  try{return {available:true,mode:config(true).mode};}catch{return {available:false};}
}

function database(){return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});}

async function rpc(name,args){
  const {data,error}=await database().rpc(name,args);
  if(error){console.error('Payment database error',name,error.code);fail(error.code==='P0001'?error.message:'Payment service temporarily unavailable.',error.code==='P0001'?409:503);}
  return data;
}

async function request(path,method='GET',body,key){
  const c=config();
  const response=await fetch(c.base+path,{method,headers:{'Content-Type':'application/json','x-api-version':'2025-01-01','x-client-id':c.id,'x-client-secret':c.secret,...(key?{'x-idempotency-key':key}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(15000)}).catch(()=>fail('Payment provider is temporarily unavailable. Please check your booking before retrying.',503));
  const data=await response.json().catch(()=>null);
  if(!response.ok&&data?.code==='order_expiry_time_invalid'){
    console.error('Cashfree expiry rejected',JSON.stringify({expiry:body?.order_expiry_time,serverDate:response.headers?.get('date'),message:data.message}));
    fail('Payment expiry was rejected by Cashfree. Please check the server terminal for expiry details.',503);
  }
  if(!response.ok||!data){console.error('Cashfree API error',response.status,data?.code);fail(response.status===404?'Payment order not found':'Payment provider could not complete the request.',response.status===404?404:503);}
  return data;
}

const paise=value=>Math.round(Number(value)*100);

export function validSignature(raw,timestamp,signature,secret){
  if(typeof raw!=='string'||!timestamp||!signature||!secret)return false;
  const expected=createHmac('sha256',secret).update(timestamp+raw).digest();
  const received=Buffer.from(signature,'base64');
  return expected.length===received.length&&timingSafeEqual(expected,received);
}

async function createCheckout(input,user){
  const c=config(true);
  if(!user?.id||!user.email||!uuid.test(input?.id||''))fail('Invalid booking');
  const phone=String(input.phone||'').replace(/[ -]/g,'');
  if(!/^[6-9][0-9]{9}$/.test(phone))fail('Enter a valid 10-digit Indian mobile number');
  if(input.accepted!==true)fail('Accept the booking policies to continue');
  const booking=await rpc('prepare_cashfree_checkout',{p_booking:input.id,p_user:user.id,p_phone:phone,p_policy:merchant.policyVersion,p_mode:c.mode});
  const expiry=new Date(booking.expiry);
  if(!Number.isFinite(expiry.getTime())||expiry.getTime()<=Date.now())fail('Payment reservation expired. Please create a new booking.',409);
  // Normalize PostgreSQL microseconds to a whole-second UTC timestamp.
  booking.expiry=expiry.toISOString().replace(/\.\d{3}Z$/, 'Z');
  let order;
  try{order=await request('/orders/'+booking.id);}catch(error){
    if(error.status!==404)throw error;
    if(expiry.getTime()-Date.now()<=16*60*1000)fail('This reservation has too little time left for payment. Please create a fresh booking.',409);
    order=await request('/orders','POST',{order_id:booking.id,order_amount:Number(booking.amount)/100,order_currency:'INR',customer_details:{customer_id:user.id,customer_email:user.email,customer_phone:booking.phone},order_meta:{return_url:c.origin+'/payment/return?order_id={order_id}',notify_url:c.origin+'/api/payments/webhook'},order_expiry_time:booking.expiry},booking.id);
  }
  if(order.order_id!==booking.id||order.order_currency!=='INR'||paise(order.order_amount)!==Number(booking.amount))fail('Payment order verification failed',502);
  if(order.order_status==='PAID')return {orderId:booking.id,paid:true};
  if(order.order_status!=='ACTIVE'||!order.payment_session_id)fail('This payment session is no longer available.',409);
  return {orderId:booking.id,paymentSessionId:order.payment_session_id,mode:c.mode};
}

async function reconcile(id){
  const c=config();
  if(!uuid.test(id||''))fail('Invalid payment reference');
  const {data:record,error}=await database().from('cashfree_orders').select('*').eq('booking_id',id).maybeSingle();
  if(error)fail('Payment verification unavailable',503);
  if(!record||record.mode!==c.mode)fail('Payment order not found',404);
  if(record.state!=='created')return {state:record.state};
  const order=await request('/orders/'+id);
  if(order.order_id!==id||order.order_currency!=='INR'||paise(order.order_amount)!==Number(record.amount))fail('Payment amount mismatch',409);
  if(order.order_status!=='PAID')return {state:order.order_status==='ACTIVE'?'pending':'not_paid'};
  const payments=await request('/orders/'+id+'/payments');
  if(!Array.isArray(payments))fail('Payment verification pending',503);
  const paid=payments.find(p=>p.payment_status==='SUCCESS'&&p.payment_currency==='INR'&&paise(p.payment_amount)===Number(record.amount));
  if(!paid?.cf_payment_id)fail('Payment verification pending',503);
  return rpc('settle_cashfree_payment',{p_booking:id,p_payment:String(paid.cf_payment_id),p_amount:Number(record.amount),p_mode:c.mode});
}

async function verifyWebhook(raw,headers){
  const c=config();
  if(!validSignature(raw,headers?.get('x-webhook-timestamp'),headers?.get('x-webhook-signature'),c.secret))fail('Invalid webhook signature',401);
  let event;try{event=JSON.parse(raw);}catch{fail('Invalid webhook payload');}
  if(event.type!=='PAYMENT_SUCCESS_WEBHOOK'||event.data?.payment?.payment_status!=='SUCCESS')return {received:true};
  const result=await reconcile(event.data?.order?.order_id);
  if(['pending','not_paid'].includes(result.state))fail('Payment verification pending',503);
  return {received:true};
}

async function refund(id){
  config();
  if(!uuid.test(id||''))fail('Invalid refund reference');
  const {data:record,error}=await database().from('cashfree_orders').select('*').eq('booking_id',id).maybeSingle();
  if(error)fail('Refund lookup unavailable',503);
  if(!record||record.mode!==config().mode||!['refund_required','refund_pending'].includes(record.state))fail('Refund not authorized',409);
  const refundId='refund_'+id;
  let result;
  try{result=await request('/orders/'+id+'/refunds/'+refundId);}catch(error){
    if(error.status!==404)throw error;
    result=await request('/orders/'+id+'/refunds','POST',{refund_id:refundId,refund_amount:Number(record.amount)/100,refund_note:'Unfulfilled event booking'},id);
  }
  if(result.refund_id!==refundId||paise(result.refund_amount)!==Number(record.amount))fail('Refund mismatch',409);
  const state=result.refund_status==='SUCCESS'?'refunded':result.refund_status==='FAILED'?'refund_required':'refund_pending';
  const saved=await database().from('cashfree_orders').update({state,refund_id:refundId,updated_at:new Date().toISOString()}).eq('booking_id',id).in('state',['refund_required','refund_pending']);
  if(saved.error)fail('Refund reconciliation required',503);
  return {state,refundId};
}

export const paymentProvider=Object.freeze({createCheckout,verifyWebhook,reconcile,refund});
