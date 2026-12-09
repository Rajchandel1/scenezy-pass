create schema if not exists private;
--> statement-breakpoint
create table public.profiles(id uuid primary key references auth.users(id), name text not null default '', role text not null default 'customer' check(role in ('customer','organizer','admin')), active boolean not null default true);
--> statement-breakpoint
create function private.new_user() returns trigger language plpgsql security definer set search_path='' as $$ begin insert into public.profiles(id,name) values(new.id,left(coalesce(new.raw_user_meta_data->>'full_name',''),100)); return new; end $$;
--> statement-breakpoint
create trigger scenezy_new_user after insert on auth.users for each row execute function private.new_user();
--> statement-breakpoint
insert into public.profiles(id) select id from auth.users on conflict do nothing;
--> statement-breakpoint
create function private.role() returns text language sql stable security definer set search_path='' as $$ select role from public.profiles where id=auth.uid() and active $$;
--> statement-breakpoint
create table public.events(id uuid primary key default gen_random_uuid(), owner uuid not null references public.profiles, name text not null check(length(name) between 1 and 160), city text not null check(length(city) between 1 and 100), venue text not null check(length(venue) between 1 and 200), category text not null check(length(category) between 1 and 80), description text not null default '' check(length(description)<=5000), starts_at timestamptz not null, status text not null default 'pending' check(status in ('pending','live','rejected')), created_at timestamptz not null default now());
--> statement-breakpoint
create table public.tiers(id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events, name text not null check(length(name) between 1 and 80), price integer not null check(price between 0 and 100000000), capacity integer not null check(capacity between 1 and 100000), unique(event_id,name));
--> statement-breakpoint
create table public.bookings(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles, tier_id uuid not null references public.tiers, qty integer not null check(qty between 1 and 10), amount bigint not null check(amount>=0), status text not null default 'reserved' check(status in ('reserved','confirmed','cancelled')), expires_at timestamptz not null, request_id uuid not null, created_at timestamptz not null default now(), unique(user_id,request_id));
--> statement-breakpoint
create table public.tickets(id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.bookings, holder uuid not null references public.profiles, code uuid not null default gen_random_uuid() unique, checked_at timestamptz);
--> statement-breakpoint
create table public.transfers(id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.tickets, sender uuid not null references public.profiles, recipient_email text not null, secret uuid not null default gen_random_uuid() unique, status text not null default 'pending' check(status in ('pending','accepted','cancelled')), expires_at timestamptz not null default now()+interval '24 hours');
--> statement-breakpoint
create unique index transfer_pending on public.transfers(ticket_id) where status='pending';
--> statement-breakpoint
create table public.audit(id bigint generated always as identity primary key, actor uuid, action text not null, target uuid not null, created_at timestamptz not null default now());
--> statement-breakpoint
create table public.saved_events(user_id uuid references public.profiles,event_id uuid references public.events,primary key(user_id,event_id));
--> statement-breakpoint
create index events_live_date on public.events(status,starts_at,id);
--> statement-breakpoint
create index events_owner on public.events(owner);
--> statement-breakpoint
create index booking_tier_status on public.bookings(tier_id,status,expires_at);
--> statement-breakpoint
create index booking_user on public.bookings(user_id,created_at);
--> statement-breakpoint
create index ticket_holder on public.tickets(holder);
--> statement-breakpoint
create index ticket_booking on public.tickets(booking_id);
--> statement-breakpoint
alter table public.profiles enable row level security;
--> statement-breakpoint
alter table public.events enable row level security;
--> statement-breakpoint
alter table public.tiers enable row level security;
--> statement-breakpoint
alter table public.bookings enable row level security;
--> statement-breakpoint
alter table public.tickets enable row level security;
--> statement-breakpoint
alter table public.transfers enable row level security;
--> statement-breakpoint
alter table public.audit enable row level security;
--> statement-breakpoint
alter table public.saved_events enable row level security;
--> statement-breakpoint
create policy profile_self on public.profiles for select to authenticated using(id=auth.uid());
--> statement-breakpoint
create policy events_read on public.events for select using(status='live' or (private.role()='organizer' and owner=auth.uid()) or private.role()='admin');
--> statement-breakpoint
create policy tiers_read on public.tiers for select using(exists(select 1 from public.events e where e.id=event_id));
--> statement-breakpoint
create policy booking_self on public.bookings for select to authenticated using(user_id=auth.uid() and private.role() is not null);
--> statement-breakpoint
create policy ticket_self on public.tickets for select to authenticated using(holder=auth.uid() and private.role() is not null);
--> statement-breakpoint
create policy saved_self on public.saved_events for all to authenticated using(user_id=auth.uid() and private.role() is not null) with check(user_id=auth.uid() and private.role() is not null);
--> statement-breakpoint
create policy audit_admin on public.audit for select to authenticated using(private.role()='admin');
--> statement-breakpoint
revoke all on public.profiles,public.events,public.tiers,public.bookings,public.tickets,public.transfers,public.audit,public.saved_events from public,anon,authenticated;
--> statement-breakpoint
grant select on public.events,public.tiers to anon,authenticated;
--> statement-breakpoint
grant select on public.profiles,public.bookings,public.tickets,public.audit to authenticated;
--> statement-breakpoint
grant select,insert,delete on public.saved_events to authenticated;
--> statement-breakpoint
create function public.create_event(p_name text,p_city text,p_venue text,p_category text,p_description text,p_date timestamptz,p_tiers jsonb) returns uuid language plpgsql security definer set search_path='' as $$ declare v_id uuid; v jsonb; begin if private.role() is distinct from 'organizer' then raise exception 'Forbidden'; end if; if p_date<=now() or jsonb_typeof(p_tiers) is distinct from 'array' or jsonb_array_length(p_tiers) not between 1 and 20 then raise exception 'Invalid event'; end if; insert into public.events(owner,name,city,venue,category,description,starts_at) values(auth.uid(),p_name,p_city,p_venue,p_category,p_description,p_date) returning id into v_id; for v in select value from jsonb_array_elements(p_tiers) loop insert into public.tiers(event_id,name,price,capacity) values(v_id,v->>'name',(v->>'price')::int,(v->>'capacity')::int); end loop; return v_id; end $$;
--> statement-breakpoint
create function public.approve_event(p_id uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$ begin if private.role() is distinct from 'admin' or p_status not in ('live','rejected') then raise exception 'Forbidden'; end if; update public.events set status=p_status where id=p_id and status='pending'; if not found then raise exception 'Event not pending'; end if; insert into public.audit(actor,action,target) values(auth.uid(),p_status,p_id); end $$;
--> statement-breakpoint
create function public.reserve(p_tier uuid,p_qty integer,p_request uuid) returns public.bookings language plpgsql security definer set search_path='' as $$ declare t public.tiers; b public.bookings; used bigint; begin if private.role() is distinct from 'customer' or p_qty not between 1 and 10 or p_qty is null then raise exception 'Invalid reservation'; end if; perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0)); select * into b from public.bookings where user_id=auth.uid() and request_id=p_request; if found then if b.tier_id<>p_tier or b.qty<>p_qty then raise exception 'Request conflict'; end if; return b; end if; select * into t from public.tiers where id=p_tier for update; if not found or not exists(select 1 from public.events where id=t.event_id and status='live' and starts_at>now()) then raise exception 'Event unavailable'; end if; select coalesce(sum(qty),0) into used from public.bookings where tier_id=t.id and (status='confirmed' or(status='reserved' and expires_at>clock_timestamp())); if used+p_qty>t.capacity then raise exception 'Not enough tickets'; end if; if (select count(*) from public.bookings where user_id=auth.uid() and status='reserved' and expires_at>clock_timestamp())>=3 then raise exception 'Too many active holds'; end if; insert into public.bookings(user_id,tier_id,qty,amount,expires_at,request_id) values(auth.uid(),t.id,p_qty,t.price::bigint*p_qty,clock_timestamp()+interval '10 minutes',p_request) returning * into b; return b; end $$;
--> statement-breakpoint
create function public.confirm_free(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ declare b public.bookings; begin if private.role() is distinct from 'customer' then raise exception 'Forbidden'; end if; select * into b from public.bookings where id=p_id and user_id=auth.uid(); if not found then raise exception 'Booking unavailable'; end if; perform 1 from public.tiers where id=b.tier_id for update; select * into b from public.bookings where id=p_id and user_id=auth.uid() for update; if not found or b.amount<>0 then raise exception 'Payment required or booking unavailable'; end if; if b.status='confirmed' then return; end if; if b.status<>'reserved' or b.expires_at<=clock_timestamp() then raise exception 'Reservation expired'; end if; update public.bookings set status='confirmed' where id=b.id; insert into public.tickets(booking_id,holder) select b.id,b.user_id from generate_series(1,b.qty); end $$;
--> statement-breakpoint
create function public.cancel_hold(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ begin update public.bookings set status='cancelled' where id=p_id and user_id=auth.uid() and private.role()='customer' and status='reserved'; if not found then raise exception 'Reservation unavailable'; end if; end $$;
--> statement-breakpoint
create function public.scan(p_code uuid,p_event uuid) returns uuid language plpgsql security definer set search_path='' as $$ declare t public.tickets; begin if not exists(select 1 from public.events where id=p_event and (private.role()='admin' or (private.role()='organizer' and owner=auth.uid()))) then raise exception 'Forbidden'; end if; select tk.* into t from public.tickets tk join public.bookings b on b.id=tk.booking_id join public.tiers tr on tr.id=b.tier_id where tk.code=p_code and tr.event_id=p_event and b.status='confirmed' for update of tk; if not found or t.checked_at is not null then raise exception 'Invalid or already used pass'; end if; if exists(select 1 from public.transfers where ticket_id=t.id and status='pending' and expires_at>clock_timestamp()) then raise exception 'Transfer pending'; end if; update public.tickets set checked_at=now() where id=t.id; insert into public.audit(actor,action,target) values(auth.uid(),'check_in',t.id); return t.id; end $$;
--> statement-breakpoint
create function public.offer_transfer(p_ticket uuid,p_email text) returns uuid language plpgsql security definer set search_path='' as $$ declare t public.tickets; s uuid; begin if private.role() is null or p_email is null or length(p_email)>254 or position('@' in p_email)=0 then raise exception 'Invalid transfer'; end if; select * into t from public.tickets where id=p_ticket and holder=auth.uid() for update; if not found or t.checked_at is not null then raise exception 'Unavailable ticket'; end if; update public.transfers set status='cancelled' where ticket_id=t.id and status='pending' and expires_at<=clock_timestamp(); insert into public.transfers(ticket_id,sender,recipient_email) values(t.id,auth.uid(),lower(trim(p_email))) returning secret into s; return s; end $$;
--> statement-breakpoint
create function public.accept_transfer(p_secret uuid) returns void language plpgsql security definer set search_path='' as $$ declare x public.transfers; t public.tickets; begin if private.role() is null then raise exception 'Forbidden'; end if; select * into x from public.transfers where secret=p_secret; if not found then raise exception 'Invalid transfer'; end if; select * into t from public.tickets where id=x.ticket_id for update; select * into x from public.transfers where id=x.id for update; if x.status<>'pending' or x.expires_at<=clock_timestamp() or t.checked_at is not null or t.holder<>x.sender or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null and lower(email)=x.recipient_email) then raise exception 'Invalid transfer'; end if; update public.tickets set holder=auth.uid(),code=gen_random_uuid() where id=t.id; update public.transfers set status='accepted' where id=x.id; insert into public.audit(actor,action,target) values(auth.uid(),'transfer',t.id); end $$;
--> statement-breakpoint
create function public.cancel_transfer(p_ticket uuid) returns void language plpgsql security definer set search_path='' as $$ begin perform 1 from public.tickets where id=p_ticket and holder=auth.uid() for update; if not found or private.role() is null then raise exception 'Forbidden'; end if; update public.transfers set status='cancelled' where ticket_id=p_ticket and status='pending'; end $$;
--> statement-breakpoint
revoke execute on all functions in schema private from public,anon,authenticated;
--> statement-breakpoint
grant usage on schema private to anon,authenticated;
--> statement-breakpoint
grant execute on function private.role() to anon,authenticated;
--> statement-breakpoint
revoke execute on function public.create_event(text,text,text,text,text,timestamptz,jsonb),public.approve_event(uuid,text),public.reserve(uuid,integer,uuid),public.confirm_free(uuid),public.cancel_hold(uuid),public.scan(uuid,uuid),public.offer_transfer(uuid,text),public.accept_transfer(uuid),public.cancel_transfer(uuid) from public,anon;
--> statement-breakpoint
grant execute on function public.create_event(text,text,text,text,text,timestamptz,jsonb),public.approve_event(uuid,text),public.reserve(uuid,integer,uuid),public.confirm_free(uuid),public.cancel_hold(uuid),public.scan(uuid,uuid),public.offer_transfer(uuid,text),public.accept_transfer(uuid),public.cancel_transfer(uuid) to authenticated;
