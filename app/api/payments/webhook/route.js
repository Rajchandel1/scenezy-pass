import {NextResponse} from 'next/server';
import {paymentProvider} from '../../../../lib/payments/index.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(request){
 try{
  const reader=request.body?.getReader();
  if(!reader)return NextResponse.json({error:'Empty request'},{status:400});
  let size=0;const chunks=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144){await reader.cancel();return NextResponse.json({error:'Payload too large'},{status:413});}chunks.push(Buffer.from(value));}
  const raw=Buffer.concat(chunks).toString('utf8');
  return NextResponse.json(await paymentProvider.verifyWebhook(raw,request.headers));
 }catch(error){console.error('Payment webhook failed',error.status||500);return NextResponse.json({error:'Webhook verification failed'},{status:error.status||500});}
}
