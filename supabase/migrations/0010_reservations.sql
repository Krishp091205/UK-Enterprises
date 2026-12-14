-- Reservation identity: enquiries carry an explicit kind instead of a magic message.
alter table enquiries add column kind text not null default 'enquiry' check (kind in ('enquiry', 'reservation'));
update enquiries set kind = 'reservation' where message = 'Reservation request';

-- Buyers can only insert plain enquiries; reservations come from reserve_stone.
drop policy enquiries_buyer_insert on enquiries;
create policy enquiries_buyer_insert on enquiries for insert
  with check (
    buyer_id = auth.uid() and admin_reply is null and status = 'open' and kind = 'enquiry'
    and exists (select 1 from stones where id = stone_id)
    and exists (select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved')
  );

-- "Active" reservation = status open or replied (an admin reply must not void a hold).
create or replace function reserve_stone(stone uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s stones;
  enq uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved'
  ) then
    raise exception 'stone not available';
  end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select * into s from stones where id = stone for update;
  if not found or s.status <> 'verified' or (s.tier = 'collector' and not is_collector()) then
    raise exception 'stone not available';
  end if;
  if (select count(*) from enquiries e
      where e.buyer_id = auth.uid() and e.kind = 'reservation'
        and e.status in ('open', 'replied')) >= 3 then
    raise exception 'reservation limit reached';
  end if;
  update stones set status = 'reserved' where id = stone;
  insert into enquiries (stone_id, buyer_id, message, kind)
  values (stone, auth.uid(), 'Reservation request', 'reservation') returning id into enq;
  return enq;
end $$;

create or replace function public.admin_create_order(enquiry_id uuid, amount bigint, commission bigint)
returns uuid
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  enq enquiries;
  s stones;
  oid uuid;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  if amount < 1 or commission < 0 then raise exception 'invalid amount'; end if;
  select * into enq from enquiries where id = enquiry_id for update;
  if not found then raise exception 'enquiry not found'; end if;
  if enq.status = 'closed' then raise exception 'enquiry closed'; end if;
  select * into s from stones where id = enq.stone_id for update;
  if not found then raise exception 'stone not found'; end if;
  if s.status = 'sold' then raise exception 'stone sold'; end if;
  if s.status not in ('verified', 'reserved') then raise exception 'stone not available'; end if;
  if s.status = 'reserved' and enq.kind <> 'reservation' then
    raise exception 'stone is reserved by another buyer';
  end if;
  if exists (select 1 from orders where stone_id = s.id and status <> 'paid_out') then
    raise exception 'unfinished order exists';
  end if;
  insert into orders (stone_id, buyer_id, amount_inr, commission_inr, status)
  values (s.id, enq.buyer_id, amount, commission, 'awaiting_payment') returning id into oid;
  if s.status = 'verified' then update stones set status = 'reserved' where id = s.id; end if;
  update enquiries set status = 'closed' where stone_id = s.id and status <> 'closed';
  return oid;
end $$;

create or replace function public.admin_release_reservation(stone uuid)
returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  s stones;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  select * into s from stones where id = stone for update;
  if not found or s.status <> 'reserved' then raise exception 'stone not reserved'; end if;
  if exists (select 1 from orders where stone_id = stone and status <> 'paid_out') then
    raise exception 'unfinished order exists';
  end if;
  update stones set status = 'verified' where id = stone;
  update enquiries set status = 'closed'
    where stone_id = stone and kind = 'reservation' and status in ('open', 'replied');
end $$;

create or replace function public.admin_mark_payout(order_id uuid)
returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  o orders;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  select * into o from orders where id = order_id for update;
  if not found then raise exception 'order not found'; end if;
  if o.status = 'paid' then
    update orders set status = 'payout_pending' where id = order_id;
  elsif o.status = 'payout_pending' then
    update orders set status = 'paid_out' where id = order_id;
    update stones set status = 'sold' where id = o.stone_id;
  else
    raise exception 'order not payable out';
  end if;
end $$;

revoke all on function public.admin_release_reservation(uuid) from public, anon;
revoke all on function public.admin_mark_payout(uuid) from public, anon;
grant execute on function public.admin_release_reservation(uuid) to authenticated;
grant execute on function public.admin_mark_payout(uuid) to authenticated;
