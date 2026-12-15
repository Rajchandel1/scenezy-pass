create function public.event_details(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(e) || jsonb_build_object(
   'organizer',(select name from public.organizations where owner=e.owner),
   'tiers',coalesce((select jsonb_agg(to_jsonb(x) order by x.price,x.name) from (
     select t.id,t.name,t.price,t.capacity,greatest(0,t.capacity-coalesce((select sum(b.qty) from public.bookings b where b.tier_id=t.id and (b.status='confirmed' or (b.status='reserved' and b.expires_at>now()))),0)) as remaining
     from public.tiers t where t.event_id=e.id
   ) x),'[]'::jsonb))
 from public.events e where e.id=p_id and e.status='live' and e.starts_at>now()
$$;
--> statement-breakpoint
revoke execute on function public.event_details(uuid) from public;
--> statement-breakpoint
grant execute on function public.event_details(uuid) to anon,authenticated;
--> statement-breakpoint
create function public.book_free_tickets(p_tier uuid,p_qty integer,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare booking public.bookings;
begin
 if p_tier is null or p_request is null or p_qty is null or p_qty not between 1 and 10 then raise exception 'Choose a ticket tier and a quantity between 1 and 10'; end if;
 booking=public.reserve(p_tier,p_qty,p_request);
 perform public.confirm_free(booking.id);
 return jsonb_build_object('booking_id',booking.id,'quantity',booking.qty,'event_id',(select event_id from public.tiers where id=booking.tier_id));
end $$;
--> statement-breakpoint
revoke execute on function public.book_free_tickets(uuid,integer,uuid) from public,anon;
--> statement-breakpoint
grant execute on function public.book_free_tickets(uuid,integer,uuid) to authenticated;
--> statement-breakpoint
create or replace function public.my_ticket_details() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
 select tk.id,tk.code,tk.booking_id,tk.checked_at,e.id as event_id,e.name as event_name,e.starts_at,e.venue,e.city,e.category,tr.name as tier_name,tr.price
 from public.tickets tk join public.bookings b on b.id=tk.booking_id join public.tiers tr on tr.id=b.tier_id join public.events e on e.id=tr.event_id
 where tk.holder=auth.uid() and private.role() is not null and b.status='confirmed' order by b.created_at desc,tk.id limit 100
 ) x
$$;
