-- Atomic admin order creation / cancellation. Security invoker: admin RLS applies.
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
  if exists (select 1 from orders where stone_id = s.id and status <> 'paid_out') then
    raise exception 'unfinished order exists';
  end if;
  insert into orders (stone_id, buyer_id, amount_inr, commission_inr, status)
  values (s.id, enq.buyer_id, amount, commission, 'awaiting_payment') returning id into oid;
  if s.status = 'verified' then update stones set status = 'reserved' where id = s.id; end if;
  update enquiries set status = 'closed' where id = enquiry_id;
  return oid;
end $$;

create or replace function public.admin_cancel_order(order_id uuid)
returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  o orders;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  select * into o from orders where id = order_id for update;
  if not found then raise exception 'order not found'; end if;
  if o.status <> 'awaiting_payment' then raise exception 'order not cancellable'; end if;
  delete from orders where id = order_id;
  update stones set status = 'verified' where id = o.stone_id and status = 'reserved';
end $$;

revoke all on function public.admin_create_order(uuid, bigint, bigint) from public, anon;
revoke all on function public.admin_cancel_order(uuid) from public, anon;
grant execute on function public.admin_create_order(uuid, bigint, bigint) to authenticated;
grant execute on function public.admin_cancel_order(uuid) to authenticated;
