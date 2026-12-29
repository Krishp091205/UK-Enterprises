-- Attack round, 29 Dec: gaps open to a script that calls the database API directly with the public key.
-- 1. Dates. A caller could send its own created_at, so back-dated rows slipped past the hourly limits in 0017
--    and a future date kept a listing first in the catalogue. The database now sets the date itself.
-- 2. What the admin checked. A seller could change a listing between the admin opening it and pressing Verify.
--    stones.revision goes up on every change to the listing, and the site verifies only the revision shown.
-- 3. Files. A listing could name a photo or certificate that did not exist yet, and the file could be uploaded
--    after approval. A path that a listing already names can no longer be uploaded to.
-- Run after 0026, before the site code that reads stones.revision goes live.

-- 1 -------------------------------------------------------------------------------------------------------
-- Security invoker, so current_user is the real caller; the server and seeding may still set a date.
create or replace function public.stamp_created_at() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.created_at := now();
  end if;
  return new;
end $$;
revoke all on function public.stamp_created_at() from public, anon, authenticated;

drop trigger if exists enquiries_stamp on public.enquiries;
create trigger enquiries_stamp before insert on public.enquiries
  for each row execute function public.stamp_created_at();
drop trigger if exists applications_stamp on public.collector_applications;
create trigger applications_stamp before insert on public.collector_applications
  for each row execute function public.stamp_created_at();

-- 2 -------------------------------------------------------------------------------------------------------
alter table public.stones add column if not exists revision integer not null default 1;

create or replace function public.stamp_stone() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  trusted boolean := current_user in ('postgres', 'service_role', 'supabase_admin');
begin
  if tg_op = 'INSERT' then
    new.revision := 1;
    if not trusted then new.created_at := now(); end if;
    return new;
  end if;
  if not trusted then new.created_at := old.created_at; end if;
  new.revision := old.revision;
  if (new.title, new.category, new.nature, new.carat, new.clarity, new.colour, new.cut, new.price_inr,
      new.photos, new.certificate_path, new.cert_lab, new.cert_number)
     is distinct from
     (old.title, old.category, old.nature, old.carat, old.clarity, old.colour, old.cut, old.price_inr,
      old.photos, old.certificate_path, old.cert_lab, old.cert_number) then
    new.revision := old.revision + 1;
  end if;
  return new;
end $$;
revoke all on function public.stamp_stone() from public, anon, authenticated;

drop trigger if exists stones_stamp on public.stones;
create trigger stones_stamp before insert or update on public.stones
  for each row execute function public.stamp_stone();

-- 3 -------------------------------------------------------------------------------------------------------
drop policy if exists photos_seller_write on storage.objects;
create policy photos_seller_write on storage.objects for insert to authenticated
  with check (bucket_id = 'stone-photos' and public.is_approved_seller()
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.stones s
      where s.seller_id = auth.uid() and objects.name = any (s.photos)));

drop policy if exists certs_seller_write on storage.objects;
create policy certs_seller_write on storage.objects for insert to authenticated
  with check (bucket_id = 'certificates' and public.is_approved_seller()
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.stones s
      where s.seller_id = auth.uid() and s.certificate_path = objects.name));
