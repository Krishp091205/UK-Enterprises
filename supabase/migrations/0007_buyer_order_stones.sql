-- A buyer can always read the stones they have ordered, even once sold.
-- Security definer so the policy works for roles without direct access to orders (anon).
create function public.buyer_owns_order_for(stone uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from orders o where o.stone_id = stone and o.buyer_id = auth.uid())
$$;
revoke all on function public.buyer_owns_order_for(uuid) from public;
grant execute on function public.buyer_owns_order_for(uuid) to anon, authenticated;

create policy stones_buyer_order_read on stones for select
  using (public.buyer_owns_order_for(id));

-- pay_demo now also requires an approved buyer profile.
create or replace function public.pay_demo(order_id uuid, method text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ref text;
begin
  if auth.uid() is null or method is null or method not in ('upi', 'card', 'netbanking')
     or not exists (select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved') then
    raise exception 'order not payable';
  end if;
  ref := 'DEMO-' || upper(substr(md5(random()::text), 1, 10));
  update orders set status = 'paid', payment_ref = ref
  where id = order_id and buyer_id = auth.uid() and status = 'awaiting_payment';
  if not found then
    raise exception 'order not payable';
  end if;
  return ref;
end $$;
