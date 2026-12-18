-- Security review, 18 Dec, items 1 and 2: row rules chose which rows people could read, not which columns.
--
-- 1. Visitors and buyers no longer read the stones table. They read listed_stones, which has no seller_id,
--    check_note or certificate_path: photo paths are checked against the seller's folder here instead, and
--    has_certificate says whether a certificate can be shown. Sellers still read their own rows in the table
--    (stones_seller_read) and admins every row (stones_admin_all), so their pages are unchanged.
-- 2. Buyers no longer read the orders table. They read buyer_orders, which has no commission_inr.
--    payment_ref stays: it is the buyer's own payment reference and the buyer and payment pages show it.
--
-- Both views run as their owner (like seller_orders in 0001), so their WHERE clauses decide who sees which
-- rows; security_barrier keeps filters a caller adds from running ahead of those clauses.
-- Run after 0019 (sign-in limit branch) if that is applied too; the two do not touch the same objects.

-- 1. Stones -----------------------------------------------------------------------------------------------

create or replace view public.listed_stones with (security_barrier = true) as
  select
    s.id, s.title, s.tier, s.category, s.nature, s.carat, s.clarity, s.colour, s.cut, s.price_inr,
    array(
      select p from unnest(s.photos) with ordinality as u(p, n)
      where starts_with(p, s.seller_id::text || '/') and position('..' in p) = 0
      order by n
    ) as photos,
    coalesce(starts_with(s.certificate_path, s.seller_id::text || '/')
             and position('..' in s.certificate_path) = 0, false) as has_certificate,
    s.status, s.created_at,
    public.seller_label(s) as seller_label
  from public.stones s
  -- The same rows the old select rules gave: listed open stones to everyone, listed collector stones to
  -- approved collectors, a buyer's ordered stones, a seller's own stones, and every stone to an admin.
  where (s.status in ('verified', 'reserved') and (s.tier = 'open' or public.is_collector()))
     or public.buyer_owns_order_for(s.id)
     or s.seller_id = auth.uid()
     or public.is_admin();

revoke all on public.listed_stones from public, anon, authenticated;
grant select on public.listed_stones to anon, authenticated;

drop policy if exists stones_public_read on public.stones;
drop policy if exists stones_collector_read on public.stones;
drop policy if exists stones_buyer_order_read on public.stones;

-- Visitors have no rule left on the table; take the table right away too, so no rule added later reopens it.
revoke all on public.stones from anon;

-- A buyer may enquire on a stone they can see: checked against the view, since the table no longer shows them listed stones.
drop policy if exists enquiries_buyer_insert on public.enquiries;
create policy enquiries_buyer_insert on public.enquiries for insert
  with check (
    buyer_id = auth.uid() and admin_reply is null and status = 'open' and kind = 'enquiry'
    and exists (select 1 from public.listed_stones l where l.id = stone_id)
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'buyer' and status = 'approved')
  );

-- 2. Orders -----------------------------------------------------------------------------------------------

create or replace view public.buyer_orders with (security_barrier = true) as
  select o.id, o.stone_id, o.amount_inr, o.status, o.payment_ref, o.created_at
  from public.orders o
  where o.buyer_id = auth.uid();

revoke all on public.buyer_orders from public, anon, authenticated;
grant select on public.buyer_orders to authenticated;

drop policy if exists orders_buyer_read on public.orders;
