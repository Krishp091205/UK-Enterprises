-- Certificates feature (19 Dec): sellers name the lab and the report number of the certificate they upload,
-- the admin compares both with the PDF in the stone check, and the catalogue shows a "Certified" badge.
-- Run after 0020: it replaces listed_stones, keeping 0020's rule that seller_id, check_note and
-- certificate_path never reach visitors or buyers. The report number stays private too; approved accounts
-- see it on the stone page through the server, like the certificate itself.

alter table public.stones
  add column if not exists cert_lab text,
  add column if not exists cert_number text;

-- Same reason as 0011: the public key can write to stones directly, so the database checks these too.
-- New columns start empty, so these hold for every row and need no NOT VALID.
alter table public.stones
  drop constraint if exists stones_cert_details,
  add constraint stones_cert_details check (
    (cert_lab is null or cert_lab in ('GIA', 'IGI', 'HRD', 'GRS', 'SSEF', 'GUBELIN', 'AGL', 'LOTUS', 'GII', 'GTL', 'OTHER'))
    and (cert_number is null or cert_number ~ '^[A-Za-z0-9][A-Za-z0-9 ./-]{0,39}$')
    -- a lab or number only with an uploaded certificate, and a number only with its lab
    and ((cert_lab is null and cert_number is null) or certificate_path is not null)
    and (cert_number is null or cert_lab is not null)
  );

-- Same view as 0020, with cert_lab added at the end (create or replace may only add columns at the end).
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
    public.seller_label(s) as seller_label,
    case when coalesce(starts_with(s.certificate_path, s.seller_id::text || '/')
                       and position('..' in s.certificate_path) = 0, false)
         then s.cert_lab end as cert_lab
  from public.stones s
  where (s.status in ('verified', 'reserved') and (s.tier = 'open' or public.is_collector()))
     or public.buyer_owns_order_for(s.id)
     or s.seller_id = auth.uid()
     or public.is_admin();

revoke all on public.listed_stones from public, anon, authenticated;
grant select on public.listed_stones to anon, authenticated;
