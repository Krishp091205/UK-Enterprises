-- Online payments (24 Dec), built but switched off.
-- A buyer can pay an order on the payment provider's own hosted page (Razorpay payment link: UPI, card or
-- netbanking). The provider tells the site through a signed webhook, which records the payment here. The order
-- is NOT marked paid by the webhook: an admin still confirms it under Admin -> Payments, as with direct payments.
--
-- Two switches, both off: payment_settings.online_checkout (this table, default false) and the server's
-- ONLINE_PAYMENTS=on with provider keys (unset). Run after 0024.

alter table public.payment_settings add column if not exists online_checkout boolean not null default false;

create table public.online_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  buyer_id uuid not null references public.profiles on delete cascade,
  provider text not null default 'razorpay' check (provider = 'razorpay'),
  link_id text not null unique check (length(link_id) between 1 and 100),
  link_url text not null check (link_url ~ '^https://' and length(link_url) <= 300),
  amount_inr bigint not null check (amount_inr > 0),
  status text not null default 'created' check (status in ('created', 'paid', 'amount_mismatch', 'expired', 'cancelled')),
  provider_payment_id text check (length(provider_payment_id) <= 100),
  paid_paise bigint,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- One open payment link per order at a time.
create unique index online_payments_one_open on public.online_payments (order_id) where status = 'created';
create index online_payments_order on public.online_payments (order_id);

alter table public.online_payments enable row level security;
create policy "buyers read their own online payments" on public.online_payments
  for select to authenticated using (buyer_id = auth.uid());
create policy "admins read online payments" on public.online_payments
  for select to authenticated using (is_admin());
-- Only the server (service role) writes: it makes links and records the provider's signed webhook.
revoke all on public.online_payments from public, anon, authenticated;
grant select on public.online_payments to authenticated;
grant select, insert, update on public.online_payments to service_role;

-- Called by the webhook with the service role. Records a payment on a link once; the amount must be the
-- order's amount in paise and in rupees (INR), or the row is marked amount_mismatch for an admin to look at.
-- Returns the row's new status. Calling it again for the same payment changes nothing.
create function public.record_online_payment(p_link_id text, p_payment_id text, p_amount_paise bigint, p_currency text)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r online_payments%rowtype;
begin
  if p_payment_id is null or length(p_payment_id) not between 1 and 100 then
    raise exception 'bad payment id';
  end if;
  select * into r from online_payments where link_id = p_link_id for update;
  if not found then raise exception 'unknown payment link'; end if;
  if r.status in ('paid', 'amount_mismatch') then
    return r.status; -- already recorded; the provider sends webhooks more than once
  end if;
  update online_payments set
    status = case when p_currency = 'INR' and p_amount_paise = r.amount_inr * 100 then 'paid' else 'amount_mismatch' end,
    provider_payment_id = p_payment_id,
    paid_paise = p_amount_paise,
    paid_at = now()
  where id = r.id
  returning status into r.status;
  return r.status;
end $$;

-- Called by the webhook when the provider says a link expired or was cancelled with nothing paid.
create function public.close_online_payment(p_link_id text, p_status text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_status not in ('expired', 'cancelled') then raise exception 'bad status'; end if;
  update online_payments set status = p_status where link_id = p_link_id and status = 'created';
end $$;

revoke all on function public.record_online_payment(text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.close_online_payment(text, text) from public, anon, authenticated;
grant execute on function public.record_online_payment(text, text, bigint, text) to service_role;
grant execute on function public.close_online_payment(text, text) to service_role;
