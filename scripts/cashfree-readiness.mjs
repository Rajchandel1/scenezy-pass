import dotenv from 'dotenv';
dotenv.config({path: '.env.local', quiet: true});
const {originalUI} = await import('../lib/original-ui.mjs');
const {merchantReady} = await import('../lib/merchant.mjs');
const required = ['MERCHANT_LEGAL_NAME','MERCHANT_SUPPORT_EMAIL','MERCHANT_SUPPORT_PHONE','MERCHANT_REGISTERED_ADDRESS'];
let blocked = false;
function check(label, ok) { console.log(`${ok ? 'PASS' : 'BLOCKED'}: ${label}`); if (!ok) blocked = true; }
for (const key of required) check(key, Boolean(process.env[key]?.trim()));
check('Merchant policy approval', process.env.MERCHANT_POLICIES_APPROVED === 'true');
check('Merchant contact details valid and policies approved', merchantReady());
let origin;
try { origin = new URL(process.env.APP_ORIGIN); } catch {}
check('Public HTTPS application origin', Boolean(origin?.protocol === 'https:' && !['localhost','127.0.0.1','[::1]'].includes(origin.hostname)));
for (const name of ['index','event']) {
  const html = await (await originalUI(name)).text();
  check(`${name}: public policy footer`, ['about-us','contact-us','privacy-policy','terms-and-conditions','refund-policy','shipping-policy'].every(slug => html.includes(`href="/${slug}"`)));
}
console.log('\nPayment integration configuration (separate from website application):');
for (const key of ['CASHFREE_MODE','CASHFREE_APP_ID','CASHFREE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY']) console.log(`${process.env[key] ? 'SET' : 'MISSING'}: ${key}`);
console.log('\nKYC, bank verification, deployed website, database migration and sandbox transactions still require independent verification. This check does not certify Cashfree approval.');
process.exitCode = blocked ? 1 : 0;
