create table private.admin_emails(email text primary key check(email=lower(trim(email))));
--> statement-breakpoint
revoke all on private.admin_emails from public,anon,authenticated;
--> statement-breakpoint
create table public.organizations(id uuid primary key default gen_random_uuid(), owner uuid not null unique references public.profiles(id), name text not null check(length(trim(name)) between 2 and 160), created_at timestamptz not null default now());
--> statement-breakpoint
alter table public.organizations enable row level security;
--> statement-breakpoint
revoke all on public.organizations from public,anon,authenticated;
--> statement-breakpoint
grant select on public.organizations to authenticated;
--> statement-breakpoint
create policy organization_self on public.organizations for select to authenticated using(owner=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and active));
--> statement-breakpoint
insert into public.organizations(owner,name) select id,case when length(trim(name))>=2 then left(trim(name),160) else 'Event partner' end from public.profiles where role='organizer' or exists(select 1 from public.events where owner=profiles.id) on conflict(owner) do nothing;
--> statement-breakpoint
create or replace function private.role() returns text language sql stable security definer set search_path='' as $$ select case when exists(select 1 from auth.users u join private.admin_emails a on a.email=lower(trim(u.email)) where u.id=p.id and u.email_confirmed_at is not null) then 'admin' when exists(select 1 from public.organizations o where o.owner=p.id) then 'organizer' else 'customer' end from public.profiles p where p.id=auth.uid() and p.active $$;
--> statement-breakpoint
create function public.portal_access() returns jsonb language sql stable security definer set search_path='' as $$ select jsonb_build_object('role',private.role(),'partner',exists(select 1 from public.organizations where owner=auth.uid()) and private.role() is not null) $$;
--> statement-breakpoint
revoke execute on function public.portal_access() from public,anon;
--> statement-breakpoint
grant execute on function public.portal_access() to authenticated;
--> statement-breakpoint
create function public.join_partner(p_name text) returns uuid language plpgsql security definer set search_path='' as $$ declare v_id uuid; begin if private.role() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'Verified account required'; end if; if p_name is null or length(trim(p_name)) not between 2 and 160 then raise exception 'Enter a valid business name'; end if; insert into public.organizations(owner,name) values(auth.uid(),trim(p_name)) on conflict(owner) do nothing returning id into v_id; if v_id is null then select id into v_id from public.organizations where owner=auth.uid(); end if; return v_id; end $$;
--> statement-breakpoint
revoke execute on function public.join_partner(text) from public,anon;
--> statement-breakpoint
grant execute on function public.join_partner(text) to authenticated;
--> statement-breakpoint
create or replace function public.create_event(p_name text,p_city text,p_venue text,p_category text,p_description text,p_date timestamptz,p_tiers jsonb) returns uuid language plpgsql security definer set search_path='' as $$ declare v_id uuid; v jsonb; begin if private.role() is null or not exists(select 1 from public.organizations where owner=auth.uid()) then raise exception 'Forbidden'; end if; if p_date<=now() or jsonb_typeof(p_tiers) is distinct from 'array' or jsonb_array_length(p_tiers) not between 1 and 20 then raise exception 'Invalid event'; end if; insert into public.events(owner,name,city,venue,category,description,starts_at) values(auth.uid(),p_name,p_city,p_venue,p_category,p_description,p_date) returning id into v_id; for v in select value from jsonb_array_elements(p_tiers) loop insert into public.tiers(event_id,name,price,capacity) values(v_id,v->>'name',(v->>'price')::int,(v->>'capacity')::int); end loop; return v_id; end $$;
--> statement-breakpoint
create or replace function public.reserve(p_tier uuid,p_qty integer,p_request uuid) returns public.bookings language plpgsql security definer set search_path='' as $$ declare t public.tiers; b public.bookings; used bigint; begin if private.role() is null or p_qty not between 1 and 10 or p_qty is null then raise exception 'Invalid reservation'; end if; perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0)); select * into b from public.bookings where user_id=auth.uid() and request_id=p_request; if found then if b.tier_id<>p_tier or b.qty<>p_qty then raise exception 'Request conflict'; end if; return b; end if; select * into t from public.tiers where id=p_tier for update; if not found or not exists(select 1 from public.events where id=t.event_id and status='live' and starts_at>now()) then raise exception 'Event unavailable'; end if; select coalesce(sum(qty),0) into used from public.bookings where tier_id=t.id and (status='confirmed' or(status='reserved' and expires_at>clock_timestamp())); if used+p_qty>t.capacity then raise exception 'Not enough tickets'; end if; if (select count(*) from public.bookings where user_id=auth.uid() and status='reserved' and expires_at>clock_timestamp())>=3 then raise exception 'Too many active holds'; end if; insert into public.bookings(user_id,tier_id,qty,amount,expires_at,request_id) values(auth.uid(),t.id,p_qty,t.price::bigint*p_qty,clock_timestamp()+interval '10 minutes',p_request) returning * into b; return b; end $$;
--> statement-breakpoint
create or replace function public.confirm_free(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ declare b public.bookings; begin if private.role() is null then raise exception 'Forbidden'; end if; select * into b from public.bookings where id=p_id and user_id=auth.uid(); if not found then raise exception 'Booking unavailable'; end if; perform 1 from public.tiers where id=b.tier_id for update; select * into b from public.bookings where id=p_id and user_id=auth.uid() for update; if not found or b.amount<>0 then raise exception 'Payment required or booking unavailable'; end if; if b.status='confirmed' then return; end if; if b.status<>'reserved' or b.expires_at<=clock_timestamp() then raise exception 'Reservation expired'; end if; update public.bookings set status='confirmed' where id=b.id; insert into public.tickets(booking_id,holder) select b.id,b.user_id from generate_series(1,b.qty); end $$;
--> statement-breakpoint
create or replace function public.cancel_hold(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ begin update public.bookings set status='cancelled' where id=p_id and user_id=auth.uid() and private.role() is not null and status='reserved'; if not found then raise exception 'Reservation unavailable'; end if; end $$;
