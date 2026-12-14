-- Demo checkout: buyers cannot update orders directly, so payment goes through this function.
create function public.pay_demo(order_id uuid, method text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ref text;
begin
  if auth.uid() is null or method is null or method not in ('upi', 'card', 'netbanking') then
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

revoke all on function public.pay_demo(uuid, text) from public, anon;
grant execute on function public.pay_demo(uuid, text) to authenticated;
