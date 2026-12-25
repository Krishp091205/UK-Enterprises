-- Online payment safety (25 Dec, break-and-recheck). Online payments stay switched off.
-- 1. Cancelling an order deleted its online payment rows with it (on delete cascade), so a payment that had
--    arrived online, or a payment link still open on Razorpay, left no record here. An admin can now cancel an
--    order only when it has no online payment that arrived and no payment link still open; the site cancels open
--    links on Razorpay first (src/lib/payments/online.ts). Closed links are still removed with the order.
-- 2. A second payment for one order (on an older link, or after an admin already marked the order paid) was
--    recorded as an ordinary payment. It is now recorded as 'duplicate', and Admin -> Payments says to refund it.
-- Run after 0025.

alter table public.online_payments drop constraint if exists online_payments_status_check;
alter table public.online_payments add constraint online_payments_status_check
  check (status in ('created', 'paid', 'amount_mismatch', 'duplicate', 'expired', 'cancelled'));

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
  if exists (select 1 from online_payments p where p.order_id = o.id and p.status in ('paid', 'amount_mismatch', 'duplicate')) then
    raise exception 'order has an online payment';
  end if;
  if exists (select 1 from online_payments p where p.order_id = o.id and p.status = 'created' and p.expires_at > now()) then
    raise exception 'order has an open payment link';
  end if;
  delete from orders where id = o.id;
  update stones set status = 'verified' where id = o.stone_id and status = 'reserved';
end $$;

revoke all on function public.admin_cancel_order(uuid) from public, anon;
grant execute on function public.admin_cancel_order(uuid) to authenticated;

create or replace function public.record_online_payment(p_link_id text, p_payment_id text, p_amount_paise bigint, p_currency text)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r online_payments%rowtype;
  o orders%rowtype;
begin
  if p_payment_id is null or length(p_payment_id) not between 1 and 100 then
    raise exception 'bad payment id';
  end if;
  select * into r from online_payments where link_id = p_link_id for update;
  if not found then raise exception 'unknown payment link'; end if;
  if r.status in ('paid', 'amount_mismatch', 'duplicate') then
    return r.status; -- already recorded; the provider sends webhooks more than once
  end if;
  select * into o from orders where id = r.order_id for update;
  update online_payments set
    status = case
      when o.status <> 'awaiting_payment'
        or exists (select 1 from online_payments x where x.order_id = r.order_id and x.id <> r.id and x.status in ('paid', 'amount_mismatch', 'duplicate'))
        then 'duplicate'
      when p_currency = 'INR' and p_amount_paise = r.amount_inr * 100 then 'paid'
      else 'amount_mismatch' end,
    provider_payment_id = p_payment_id,
    paid_paise = p_amount_paise,
    paid_at = now()
  where id = r.id
  returning status into r.status;
  return r.status;
end $$;

revoke all on function public.record_online_payment(text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.record_online_payment(text, text, bigint, text) to service_role;
