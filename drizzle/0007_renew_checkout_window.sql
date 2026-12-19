create or replace function public.prepare_cashfree_checkout(p_booking uuid,p_user uuid,p_phone text,p_policy text,p_mode text) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.bookings; o public.cashfree_orders; starts timestamptz; expiry timestamptz;
begin
 select * into b from public.bookings where id=p_booking and user_id=p_user;
 if not found then raise exception 'Booking unavailable'; end if;
 perform 1 from public.tiers where id=b.tier_id for update;
 select * into b from public.bookings where id=p_booking and user_id=p_user for update;
 if not found or b.status<>'reserved' or b.expires_at<=clock_timestamp() or b.amount<100 then raise exception 'Reservation expired or unavailable'; end if;
 if not exists(select 1 from public.profiles where id=p_user and active) then raise exception 'Account unavailable'; end if;
 select e.starts_at into starts from public.events e join public.tiers t on t.event_id=e.id where t.id=b.tier_id and e.status='live';
 if starts is null or starts<=clock_timestamp()+interval '20 minutes' then raise exception 'Event unavailable for online payment'; end if;
 select * into o from public.cashfree_orders where booking_id=b.id;
 if found then
   if o.mode<>p_mode or o.state<>'created' or o.order_expiry<=clock_timestamp() then raise exception 'Payment order unavailable'; end if;
   if o.order_expiry<=clock_timestamp()+interval '17 minutes' then
     expiry:=least(starts,clock_timestamp()+interval '20 minutes');
     update public.cashfree_orders set order_expiry=expiry,updated_at=clock_timestamp() where booking_id=b.id returning * into o;
     update public.bookings set expires_at=expiry where id=b.id;
   end if;
 else
   expiry:=least(starts,clock_timestamp()+interval '20 minutes');
   insert into public.cashfree_orders(booking_id,amount,mode,customer_phone,policy_version,order_expiry) values(b.id,b.amount,p_mode,p_phone,p_policy,expiry) returning * into o;
   update public.bookings set expires_at=expiry where id=b.id;
 end if;
 return jsonb_build_object('id',b.id,'amount',b.amount,'phone',o.customer_phone,'expiry',o.order_expiry);
end $$;
