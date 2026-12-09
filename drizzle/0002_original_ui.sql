alter table public.profiles add column city text not null default 'Ahmedabad' check(length(city) between 1 and 100), add column interests text[] not null default '{}' check(cardinality(interests)<=30);
--> statement-breakpoint
create function public.update_my_profile(p_name text default null,p_city text default null,p_interests text[] default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if private.role() is null then raise exception 'Forbidden'; end if;
 if (p_name is not null and length(trim(p_name)) not between 1 and 100) or (p_city is not null and length(trim(p_city)) not between 1 and 100) or (p_interests is not null and (cardinality(p_interests)>30 or exists(select 1 from unnest(p_interests) x where x is null or length(x) not between 1 and 80))) then raise exception 'Invalid profile'; end if;
 update public.profiles set name=coalesce(trim(p_name),name),city=coalesce(trim(p_city),city),interests=coalesce(p_interests,interests) where id=auth.uid();
end $$;
--> statement-breakpoint
create function public.my_ticket_details() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
 select tk.id,tk.code,tk.checked_at,e.id as event_id,e.name as event_name,e.starts_at,e.venue,e.city,e.category,tr.name as tier_name
 from public.tickets tk join public.bookings b on b.id=tk.booking_id join public.tiers tr on tr.id=b.tier_id join public.events e on e.id=tr.event_id
 where tk.holder=auth.uid() and private.role() is not null and b.status='confirmed' order by e.starts_at desc,tk.id limit 100
 ) x
$$;
--> statement-breakpoint
create function public.workspace_snapshot(p_admin boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare out_json jsonb;
begin
 if p_admin is true then
  if private.role() is distinct from 'admin' then raise exception 'Forbidden'; end if;
 elsif p_admin is not false or private.role() is null or not exists(select 1 from public.organizations where owner=auth.uid()) then raise exception 'Forbidden'; end if;
 with ev as (select e.* from public.events e where p_admin or e.owner=auth.uid()),
 tr as (select t.* from public.tiers t join ev on ev.id=t.event_id),
 bk as (select b.*,tr.event_id from public.bookings b join tr on tr.id=b.tier_id),
 sold as (select tier_id,sum(qty) as qty,sum(amount) as amount from bk where status='confirmed' group by tier_id),
 checks as (select b.event_id,count(*) as n from public.tickets t join bk b on b.id=t.booking_id where t.checked_at is not null and b.status='confirmed' group by b.event_id),
 tier_rows as (select tr.id,tr.event_id,tr.name,tr.capacity,coalesce(sold.qty,0) as sold,coalesce(sold.amount,0) as amount from tr left join sold on sold.tier_id=tr.id),
 event_rows as (select ev.id,ev.owner,ev.name,ev.city,ev.venue,ev.category,ev.starts_at,ev.status,coalesce((select sum(capacity) from tier_rows where event_id=ev.id),0) as capacity,coalesce((select sum(sold) from tier_rows where event_id=ev.id),0) as sold,coalesce((select n from checks where event_id=ev.id),0) as checked from ev),
 recent as (select bk.id,bk.user_id,bk.event_id,bk.amount,bk.status,p.name from bk join public.profiles p on p.id=bk.user_id order by bk.created_at desc limit 100)
 select jsonb_build_object('events',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from event_rows order by starts_at desc limit 100) x),'[]'::jsonb),'tiers',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from tier_rows order by event_id,id limit 100) x),'[]'::jsonb),'bookings',coalesce((select jsonb_agg(to_jsonb(recent)) from recent),'[]'::jsonb),'totals',jsonb_build_object('amount',coalesce((select sum(amount) from sold),0),'sold',coalesce((select sum(qty) from sold),0),'checked',coalesce((select sum(n) from checks),0)), 'organization',(select name from public.organizations where owner=auth.uid())) into out_json;
 if p_admin then
  out_json=out_json||jsonb_build_object('organizations',coalesce((select jsonb_agg(to_jsonb(x)) from (select owner,name from public.organizations order by created_at desc limit 100) x),'[]'::jsonb),'customers',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,name,active,city from public.profiles order by id limit 100) x),'[]'::jsonb),'audit',coalesce((select jsonb_agg(to_jsonb(x)) from (select action,target,created_at from public.audit order by id desc limit 100) x),'[]'::jsonb));
 end if;
 return out_json;
end $$;
--> statement-breakpoint
revoke execute on function public.update_my_profile(text,text,text[]),public.my_ticket_details(),public.workspace_snapshot(boolean) from public,anon;
--> statement-breakpoint
grant execute on function public.update_my_profile(text,text,text[]),public.my_ticket_details(),public.workspace_snapshot(boolean) to authenticated;
