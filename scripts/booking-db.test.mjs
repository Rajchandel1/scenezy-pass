import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import QRCode from 'qrcode';
import {connect} from './db-connection.mjs';

test('database booking creates unique QR tickets, is idempotent and rejects invalid scans',{skip:process.env.RUN_DB_TESTS!=='1'},async()=>{
  const client=connect(),owner=randomUUID(),buyer=randomUUID(),event=randomUUID(),hidden=randomUUID(),free=randomUUID(),paid=randomUUID(),request=randomUUID();
  const rollback=new Error('ROLLBACK_TEST_FIXTURES');
  try {
    await assert.rejects(client.begin(async tx=>{
      // Exercise the migration before committing it; all fixtures and checks roll back.
      const migration=readFileSync(new URL('../drizzle/0003_booking_details.sql',import.meta.url),'utf8');
      for(const statement of migration.split('--> statement-breakpoint'))if(statement.trim())await tx.unsafe(statement.replace(/create function /g,'create or replace function '));
      for(const id of [owner,buyer])await tx`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(${id},${'scenezy-test-'+id+'@example.invalid'},now(),'{}'::jsonb)`;
      await tx`insert into public.organizations(owner,name) values(${owner},'Rollback test organizer')`;
      for(const [id,status] of [[event,'live'],[hidden,'pending']])await tx`insert into public.events(id,owner,name,city,venue,category,starts_at,status) values(${id},${owner},'Rollback test event','Ahmedabad','Test hall','Music',now()+interval '7 days',${status})`;
      await tx`insert into public.tiers(id,event_id,name,price,capacity) values(${free},${event},'Free',0,3),(${paid},${event},'Paid',50000,10)`;
      await tx`set local role anon`;
      const [visible]=await tx`select public.event_details(${event}) as data,public.event_details(${hidden}) as hidden`;
      assert.equal(visible.hidden,null);assert.equal(visible.data.tiers.find(t=>t.id===free).remaining,3);
      await tx`reset role`;await tx`select set_config('request.jwt.claim.sub',${buyer},true)`;await tx`set local role authenticated`;
      const [first]=await tx`select public.book_free_tickets(${free},2,${request}) as data`;
      const [repeat]=await tx`select public.book_free_tickets(${free},2,${request}) as data`;
      assert.equal(first.data.booking_id,repeat.data.booking_id);
      const [owned]=await tx`select public.my_ticket_details() as data`;
      const tickets=owned.data.filter(t=>t.booking_id===first.data.booking_id);
      assert.equal(tickets.length,2);assert.equal(new Set(tickets.map(t=>t.code)).size,2);
      for(const ticket of tickets)assert.match(await QRCode.toDataURL(ticket.code),/^data:image\/png;base64,/);
      await assert.rejects(tx.savepoint(sql=>sql`select public.book_free_tickets(${free},2,${randomUUID()})`),/Not enough tickets/);
      await assert.rejects(tx.savepoint(sql=>sql`select public.book_free_tickets(${paid},1,${randomUUID()})`),/Payment required/);
      const [holds]=await tx`select count(*)::int as count from public.bookings where tier_id=${paid}`;assert.equal(holds.count,0);
      await assert.rejects(tx.savepoint(sql=>sql`select public.scan(${tickets[0].code},${event})`),/Forbidden|You do not have scanner access for this event/);
      await tx`select set_config('request.jwt.claim.sub',${owner},true)`;
      await assert.rejects(tx.savepoint(sql=>sql`select public.scan(${tickets[0].code},${hidden})`),/Event unavailable or cancelled/);
      await assert.rejects(tx.savepoint(sql=>sql`select public.scan(${randomUUID()},${event})`),/Invalid or already used pass/);
      const [scan]=await tx`select public.scan(${tickets[0].code},${event}) as id`;assert.equal(scan.id,tickets[0].id);
      await assert.rejects(tx.savepoint(sql=>sql`select public.scan(${tickets[0].code},${event})`),/Invalid or already used pass/);
      await tx`select set_config('request.jwt.claim.sub',${buyer},true)`;const [checked]=await tx`select public.my_ticket_details() as data`;
      assert.ok(checked.data.find(t=>t.id===tickets[0].id).checked_at);assert.equal(checked.data.find(t=>t.id===tickets[1].id).checked_at,null);
      throw rollback;
    }),error=>error===rollback);
    const [clean]=await client`select exists(select 1 from public.events where id=${event}) as event,exists(select 1 from auth.users where id=${buyer}) as buyer`;
    assert.equal(clean.event,false);assert.equal(clean.buyer,false);
  }finally{await client.end({timeout:5});}
});
