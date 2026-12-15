-- Payments: the demo checkout is off unless switched on (the local seed does), and an admin
-- can confirm a payment made directly to UK Enterprises. A real payment provider would
-- replace pay_demo later and mark orders paid the same way.

create table public.payment_settings (
  id boolean primary key default true check (id),
  demo_checkout boolean not null default false
);
insert into public.payment_settings default values;

alter table public.payment_settings enable row level security;
create policy "anyone signed in reads payment settings" on public.payment_settings
  for select to authenticated using (true);
revoke insert, update, delete on public.payment_settings from anon, authenticated;

create or replace function public.pay_demo(order_id uuid, method text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ref text;
begin
  if auth.uid() is null or method is null or method not in ('upi', 'card', 'netbanking')
     or not exists (select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved')
     or not coalesce((select demo_checkout from payment_settings), false) then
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

create function public.admin_confirm_payment(order_id uuid, ref text) returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  ref := btrim(ref);
  if ref is null or length(ref) not between 1 and 100 then raise exception 'bad reference'; end if;
  update orders set status = 'paid', payment_ref = ref
  where id = order_id and status = 'awaiting_payment';
  if not found then raise exception 'order not payable'; end if;
end $$;

revoke all on function public.admin_confirm_payment(uuid, text) from public, anon;
grant execute on function public.admin_confirm_payment(uuid, text) to authenticated;
