create table public.event_categories(name text primary key check(length(name) between 1 and 80 and name=trim(name) and lower(name)<>'all'));
--> statement-breakpoint
insert into public.event_categories(name) values ('New Year'),('Garba'),('Holi'),('Music'),('Parties'),('Comedy') on conflict do nothing;
--> statement-breakpoint
create function private.normalize_category(p_name text) returns text language sql immutable set search_path='' as $$ select case lower(trim(p_name)) when 'party' then 'Parties' when 'parties' then 'Parties' when 'parties & dj' then 'Parties' when 'garba' then 'Garba' when 'navratri' then 'Garba' when 'music' then 'Music' when 'live music' then 'Music' when 'comedy' then 'Comedy' when 'holi' then 'Holi' when 'new year' then 'New Year' when '' then 'Other' when 'all' then 'Other' else trim(p_name) end $$;
--> statement-breakpoint
revoke all on function private.normalize_category(text) from public,anon,authenticated;
--> statement-breakpoint
create unique index event_categories_name_key on public.event_categories(lower(name));
--> statement-breakpoint
update public.events set category=private.normalize_category(category);
--> statement-breakpoint
insert into public.event_categories(name) select distinct category from public.events on conflict do nothing;
--> statement-breakpoint
alter table public.event_categories enable row level security;
--> statement-breakpoint
revoke all on public.event_categories from public,anon,authenticated;
--> statement-breakpoint
grant select on public.event_categories to anon,authenticated;
--> statement-breakpoint
create policy categories_read on public.event_categories for select to anon,authenticated using(true);
--> statement-breakpoint
alter table public.events add constraint events_category_fk foreign key(category) references public.event_categories(name);
--> statement-breakpoint
alter table public.events drop constraint events_status_check;
--> statement-breakpoint
alter table public.events add constraint events_status_check check(status in ('pending','live','rejected','cancelled'));
--> statement-breakpoint
create table private.gate_staff(id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id),email text not null check(email=lower(trim(email))),user_id uuid references public.profiles(id),status text not null default 'pending' check(status in ('pending','accepted','revoked')),created_at timestamptz not null default now(),unique(event_id,email));
--> statement-breakpoint
revoke all on private.gate_staff from public,anon,authenticated;
--> statement-breakpoint
create function public.invite_gate_staff(p_event uuid,p_email text) returns uuid language plpgsql security definer set search_path='' as $$ declare v_id uuid; v_email text:=lower(trim(p_email)); begin if private.role() is null or not exists(select 1 from public.events where id=p_event and owner=auth.uid() and status in ('pending','live')) then raise exception 'Event access denied'; end if; if v_email is null or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Enter a valid email address'; end if; insert into private.gate_staff(event_id,email) values(p_event,v_email) on conflict(event_id,email) do update set status='pending',user_id=null,created_at=now() where private.gate_staff.status='revoked' returning id into v_id; if v_id is null then raise exception 'An invitation already exists for this email and event'; end if; insert into public.audit(actor,action,target) values(auth.uid(),'staff_invited',v_id); return v_id; end $$;
--> statement-breakpoint
create function public.my_gate_invitations() returns jsonb language sql stable security definer set search_path='' as $$ select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select g.id,g.event_id,g.status,e.name as event_name,e.starts_at,e.venue,e.status as event_status,o.name as organizer_name from private.gate_staff g join public.events e on e.id=g.event_id left join public.organizations o on o.owner=e.owner join auth.users u on u.id=auth.uid() where private.role() is not null and u.email_confirmed_at is not null and g.email=lower(trim(u.email)) and g.status in ('pending','accepted') and e.status in ('pending','live') and (g.status='pending' or g.user_id=auth.uid()) order by g.created_at desc) x $$;
--> statement-breakpoint
create function public.accept_gate_invitation(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ begin if private.role() is null then raise exception 'Account unavailable'; end if; update private.gate_staff g set status='accepted',user_id=auth.uid() where g.id=p_id and g.status='pending' and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and lower(trim(u.email))=g.email) and exists(select 1 from public.events e where e.id=g.event_id and e.status in ('pending','live')); if not found then raise exception 'Invitation unavailable'; end if; insert into public.audit(actor,action,target) values(auth.uid(),'staff_accepted',p_id); end $$;
--> statement-breakpoint
create function public.organizer_gate_staff() returns jsonb language sql stable security definer set search_path='' as $$ select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select g.id,g.event_id,g.email,g.status,e.name as event_name,g.created_at from private.gate_staff g join public.events e on e.id=g.event_id where private.role() is not null and e.owner=auth.uid() order by g.created_at desc) x $$;
--> statement-breakpoint
create function public.revoke_gate_staff(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ begin if private.role() is null then raise exception 'Forbidden'; end if; update private.gate_staff g set status='revoked' where g.id=p_id and g.status in ('pending','accepted') and exists(select 1 from public.events e where e.id=g.event_id and e.owner=auth.uid()); if not found then raise exception 'Staff invitation unavailable'; end if; insert into public.audit(actor,action,target) values(auth.uid(),'staff_revoked',p_id); end $$;
--> statement-breakpoint
create function public.staff_gate_events() returns jsonb language sql stable security definer set search_path='' as $$ select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select distinct e.id,e.name,e.starts_at,e.venue,e.status from public.events e join private.gate_staff g on g.event_id=e.id join auth.users u on u.id=auth.uid() where private.role() is not null and g.user_id=auth.uid() and g.status='accepted' and u.email_confirmed_at is not null and lower(trim(u.email))=g.email and e.status='live') x $$;
--> statement-breakpoint
create or replace function public.scan(p_code uuid,p_event uuid) returns uuid language plpgsql security definer set search_path='' as $$ declare t public.tickets; v_event public.events; begin if private.role() is null then raise exception 'Forbidden'; end if; select * into v_event from public.events where id=p_event for share; if not found or v_event.status<>'live' then raise exception 'Event unavailable or cancelled'; end if; if private.role()<>'admin' and v_event.owner<>auth.uid() then perform 1 from private.gate_staff g join auth.users u on u.id=auth.uid() where g.event_id=p_event and g.user_id=auth.uid() and g.status='accepted' and u.email_confirmed_at is not null and lower(trim(u.email))=g.email for share of g; if not found then raise exception 'You do not have scanner access for this event'; end if; end if; select tk.* into t from public.tickets tk join public.bookings b on b.id=tk.booking_id join public.tiers tr on tr.id=b.tier_id where tk.code=p_code and tr.event_id=p_event and b.status='confirmed' for update of tk; if not found or t.checked_at is not null then raise exception 'Invalid or already used pass'; end if; if exists(select 1 from public.transfers where ticket_id=t.id and status='pending' and expires_at>clock_timestamp()) then raise exception 'Transfer pending'; end if; update public.tickets set checked_at=now() where id=t.id; insert into public.audit(actor,action,target) values(auth.uid(),'check_in',t.id); return t.id; end $$;
--> statement-breakpoint
create function public.admin_add_category(p_name text) returns void language plpgsql security definer set search_path='' as $$ begin if private.role() is distinct from 'admin' then raise exception 'Forbidden'; end if; if p_name is null or lower(trim(p_name))='all' or length(trim(p_name)) not between 1 and 80 or exists(select 1 from public.event_categories where lower(name)=lower(private.normalize_category(p_name))) then raise exception 'Enter a unique category name'; end if; insert into public.event_categories(name) values(private.normalize_category(p_name)); end $$;
--> statement-breakpoint
create function public.admin_assign_category(p_event uuid,p_category text) returns void language plpgsql security definer set search_path='' as $$ begin if private.role() is distinct from 'admin' then raise exception 'Forbidden'; end if; if not exists(select 1 from public.event_categories where name=p_category) then raise exception 'Choose an existing category'; end if; update public.events set category=p_category where id=p_event; if not found then raise exception 'Event unavailable'; end if; insert into public.audit(actor,action,target) values(auth.uid(),'category_assigned',p_event); end $$;
--> statement-breakpoint
create or replace function public.approve_event(p_id uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$ begin if private.role() is distinct from 'admin' or p_status is null or p_status not in ('live','rejected','cancelled') then raise exception 'Forbidden'; end if; update public.events set status=p_status where id=p_id and ((status='pending' and p_status in ('live','rejected')) or (status='live' and p_status='cancelled')); if not found then raise exception 'Invalid event status transition'; end if; insert into public.audit(actor,action,target) values(auth.uid(),p_status,p_id); end $$;
--> statement-breakpoint
create or replace function public.confirm_free(p_id uuid) returns void language plpgsql security definer set search_path='' as $$ declare b public.bookings; begin if private.role() is null then raise exception 'Forbidden'; end if; select * into b from public.bookings where id=p_id and user_id=auth.uid(); if not found then raise exception 'Booking unavailable'; end if; perform 1 from public.tiers where id=b.tier_id for update; select * into b from public.bookings where id=p_id and user_id=auth.uid() for update; if not found or b.amount<>0 then raise exception 'Payment required or booking unavailable'; end if; if b.status='confirmed' then return; end if; perform 1 from public.events e join public.tiers t on t.event_id=e.id where t.id=b.tier_id and e.status='live' and e.starts_at>now() for share of e; if not found then raise exception 'Event unavailable or cancelled'; end if; if b.status<>'reserved' or b.expires_at<=clock_timestamp() then raise exception 'Reservation expired'; end if; update public.bookings set status='confirmed' where id=b.id; insert into public.tickets(booking_id,holder) select b.id,b.user_id from generate_series(1,b.qty); end $$;
--> statement-breakpoint
revoke execute on function public.invite_gate_staff(uuid,text),public.my_gate_invitations(),public.accept_gate_invitation(uuid),public.organizer_gate_staff(),public.revoke_gate_staff(uuid),public.staff_gate_events(),public.admin_add_category(text),public.admin_assign_category(uuid,text) from public,anon;
--> statement-breakpoint
grant execute on function public.invite_gate_staff(uuid,text),public.my_gate_invitations(),public.accept_gate_invitation(uuid),public.organizer_gate_staff(),public.revoke_gate_staff(uuid),public.staff_gate_events(),public.admin_add_category(text),public.admin_assign_category(uuid,text) to authenticated;
--> statement-breakpoint
create function public.decline_gate_invitation(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if private.role() is null then raise exception 'Account unavailable'; end if;
 update private.gate_staff g set status='revoked' where g.id=p_id and g.status='pending' and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and lower(trim(u.email))=g.email);
 if not found then raise exception 'Invitation unavailable'; end if;
 insert into public.audit(actor,action,target) values(auth.uid(),'staff_declined',p_id);
end $$;
--> statement-breakpoint
create function public.admin_delete_category(p_name text) returns void language plpgsql security definer set search_path='' as $$
begin
 if private.role() is distinct from 'admin' then raise exception 'Forbidden'; end if;
 if exists(select 1 from public.events where category=p_name) then raise exception 'Reassign linked events before removing this category'; end if;
 delete from public.event_categories where name=p_name;
 if not found then raise exception 'Category unavailable'; end if;
end $$;
--> statement-breakpoint
revoke execute on function public.decline_gate_invitation(uuid),public.admin_delete_category(text) from public,anon;
--> statement-breakpoint
grant execute on function public.decline_gate_invitation(uuid),public.admin_delete_category(text) to authenticated;
--> statement-breakpoint
create or replace function public.create_event(p_name text,p_city text,p_venue text,p_category text,p_description text,p_date timestamptz,p_tiers jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v jsonb; category_name text;
begin
 if private.role() is null or not exists(select 1 from public.organizations where owner=auth.uid()) then raise exception 'Forbidden'; end if;
 select name into category_name from public.event_categories where lower(name)=lower(private.normalize_category(p_category));
 if category_name is null then raise exception 'Choose a category from the list'; end if;
 if p_date is null or p_date<=now() or jsonb_typeof(p_tiers) is distinct from 'array' then raise exception 'Invalid event'; end if;
 if jsonb_array_length(p_tiers) not between 1 and 20 then raise exception 'Add between 1 and 20 ticket tiers'; end if;
 insert into public.events(owner,name,city,venue,category,description,starts_at) values(auth.uid(),p_name,p_city,p_venue,category_name,p_description,p_date) returning id into v_id;
 for v in select value from jsonb_array_elements(p_tiers) loop
  insert into public.tiers(event_id,name,price,capacity) values(v_id,v->>'name',(v->>'price')::int,(v->>'capacity')::int);
 end loop;
 return v_id;
end $$;
