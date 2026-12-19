create table public.cashfree_orders (
 booking_id uuid primary key references public.bookings(id),
 amount bigint not null check(amount>=100),
 currency text not null default 'INR' check(currency='INR'),
 mode text not null check(mode in ('sandbox','production')),
 state text not null default 'created' check(state in ('created','confirmed','sandbox_paid','refund_required','refund_pending','refunded')),
 provider_payment_id text unique,
 refund_id text unique,
 customer_phone text not null,
 policy_version text not null,
 consent_at timestamptz not null default now(),
 order_expiry timestamptz not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
--> statement-breakpoint
alter table public.cashfree_orders enable row level security;
--> statement-breakpoint
revoke all on public.cashfree_orders from public,anon,authenticated;
--> statement-breakpoint
grant select,insert,update on public.cashfree_orders to service_role;
--> statement-breakpoint
create index cashfree_orders_state on public.cashfree_orders(state,updated_at);
--> statement-breakpoint
create function public.prepare_cashfree_checkout(p_booking uuid,p_user uuid,p_phone text,p_policy text,p_mode text) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.bookings; o public.cashfree_orders; starts timestamptz; expiry timestamptz;
begin
 select * into b from public.bookings where id=p_booking and user_id=p_user;
 if not found then raise exception 'Booking unavailable'; end if;
 perform 1 from public.tiers where id=b.tier_id for update;
 select * into b from public.bookings where id=p_booking and user_id=p_user for update;
 if not found or b.status<>'reserved' or b.expires_at<=clock_timestamp() or b.amount<100 then raise exception 'Reservation expired or unavailable'; end if;
 if not exists(select 1 from public.profiles where id=p_user and active) then raise exception 'Account unavailable'; end if;
 select e.starts_at into starts from public.events e join public.tiers t on t.event_id=e.id where t.id=b.tier_id and e.status='live';
 if starts is null or starts<=clock_timestamp()+interval '10 minutes' then raise exception 'Event unavailable for online payment'; end if;
 select * into o from public.cashfree_orders where booking_id=b.id;
 if found then
   if o.mode<>p_mode or o.state<>'created' or o.order_expiry<=clock_timestamp() then raise exception 'Payment order unavailable'; end if;
 else
   expiry:=least(starts,clock_timestamp()+interval '15 minutes');
   insert into public.cashfree_orders(booking_id,amount,mode,customer_phone,policy_version,order_expiry) values(b.id,b.amount,p_mode,p_phone,p_policy,expiry) returning * into o;
   update public.bookings set expires_at=expiry where id=b.id;
 end if;
 return jsonb_build_object('id',b.id,'amount',b.amount,'phone',o.customer_phone,'expiry',o.order_expiry);
end $$;
--> statement-breakpoint
revoke execute on function public.prepare_cashfree_checkout(uuid,uuid,text,text,text) from public,anon,authenticated;
--> statement-breakpoint
grant execute on function public.prepare_cashfree_checkout(uuid,uuid,text,text,text) to service_role;
--> statement-breakpoint
create function public.settle_cashfree_payment(p_booking uuid,p_payment text,p_amount bigint,p_mode text) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.bookings; o public.cashfree_orders; next_state text;
begin
 select * into b from public.bookings where id=p_booking;
 if not found then raise exception 'Booking not found'; end if;
 perform 1 from public.tiers where id=b.tier_id for update;
 select * into b from public.bookings where id=p_booking for update;
 select * into o from public.cashfree_orders where booking_id=b.id for update;
 if not found or o.amount<>p_amount or b.amount<>p_amount or o.mode<>p_mode or p_payment is null then raise exception 'Payment verification mismatch'; end if;
 if o.provider_payment_id is not null then
   if o.provider_payment_id<>p_payment then raise exception 'Payment reference mismatch'; end if;
   return jsonb_build_object('state',o.state);
 end if;
 if p_mode='sandbox' then
   next_state:='sandbox_paid';
   update public.bookings set status='cancelled' where id=b.id and status='reserved';
 elsif b.status='reserved' and b.expires_at>clock_timestamp() and exists(select 1 from public.events e join public.tiers t on t.event_id=e.id where t.id=b.tier_id and e.status='live' and e.starts_at>clock_timestamp()) then
   update public.bookings set status='confirmed' where id=b.id;
   insert into public.tickets(booking_id,holder) select b.id,b.user_id from generate_series(1,b.qty);
   next_state:='confirmed';
 else
   next_state:='refund_required';
 end if;
 update public.cashfree_orders set state=next_state,provider_payment_id=p_payment,updated_at=clock_timestamp() where booking_id=b.id;
 insert into public.audit(actor,action,target) values(b.user_id,'cashfree_'||next_state,b.id);
 return jsonb_build_object('state',next_state);
end $$;
--> statement-breakpoint
revoke execute on function public.settle_cashfree_payment(uuid,text,bigint,text) from public,anon,authenticated;
--> statement-breakpoint
grant execute on function public.settle_cashfree_payment(uuid,text,bigint,text) to service_role;
--> statement-breakpoint
create or replace function public.cancel_hold(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 select * into b from public.bookings where id=p_id and user_id=auth.uid();
 if not found or private.role() is null then raise exception 'Reservation unavailable'; end if;
 perform 1 from public.tiers where id=b.tier_id for update;
 perform 1 from public.bookings where id=p_id for update;
 if exists(select 1 from public.cashfree_orders where booking_id=p_id and state='created' and order_expiry>clock_timestamp()) then raise exception 'Payment session is active. Check the payment status before releasing this booking.'; end if;
 update public.bookings set status='cancelled' where id=p_id and user_id=auth.uid() and status='reserved';
 if not found then raise exception 'Reservation unavailable'; end if;
end $$;
