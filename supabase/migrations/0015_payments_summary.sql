-- Totals for the admin payments page, summed in the database so the order list can be paged.
-- Paid, payout pending and paid out count as sales; awaiting payment counts as pending.
create function public.payments_summary()
returns table (total_sales bigint, commission_earned bigint, pending_payments bigint, payouts_due bigint)
language sql stable security invoker set search_path = public, pg_temp as $$
  select
    coalesce(sum(amount_inr) filter (where status <> 'awaiting_payment'), 0)::bigint,
    coalesce(sum(commission_inr) filter (where status <> 'awaiting_payment'), 0)::bigint,
    coalesce(sum(amount_inr) filter (where status = 'awaiting_payment'), 0)::bigint,
    coalesce(sum(amount_inr - commission_inr) filter (where status = 'payout_pending'), 0)::bigint
  from orders
  where is_admin()
$$;
revoke all on function public.payments_summary() from public, anon;
grant execute on function public.payments_summary() to authenticated;
