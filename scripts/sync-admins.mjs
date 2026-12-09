import {connect} from './db-connection.mjs';
import {adminEmails} from '../lib/admin-access.mjs';
export async function syncAdmins(client){const emails=adminEmails();if(emails.some(e=>!/^\S+@\S+\.\S+$/.test(e)))throw Error('Invalid ADMIN_EMAILS');await client.begin(async tx=>{await tx`select pg_advisory_xact_lock(736421906)`;await tx`delete from private.admin_emails`;for(const email of emails)await tx`insert into private.admin_emails(email) values(${email})`;});console.log(`Admin whitelist synchronized (${emails.length} entries).`);}
if(process.argv[1]?.endsWith('sync-admins.mjs')){const client=connect();try{await syncAdmins(client);}catch(e){console.error('Admin sync failed:',e.message);process.exitCode=1;}finally{await client.end({timeout:5});}}
