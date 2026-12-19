import {renderPolicy} from '../../lib/policies.mjs';
export const dynamic='force-dynamic';
export async function GET(request,{params}){const {policy}=await params;const html=renderPolicy(policy);if(!html)return new Response('Not found',{status:404});return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
