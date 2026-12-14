-- Review fixes: private photos, enquiry insert check, reservation limit, stricter
-- guards, pinned search_path, seller_label, rejected-stone resubmission.

-- 1. stone-photos: private; owner folder and admin only. Buyers use signed URLs.
drop policy photos_read on storage.objects;
create policy photos_seller_read on storage.objects for select to authenticated
  using (bucket_id = 'stone-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 2. Buyers can only create plain open enquiries.
drop policy enquiries_buyer_insert on enquiries;
create policy enquiries_buyer_insert on enquiries for insert
  with check (
    buyer_id = auth.uid() and admin_reply is null and status = 'open'
    and exists (select 1 from stones where id = stone_id)
    and exists (select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved')
  );

-- 4 + 7. Guards run as the caller (security invoker), so current_user is the real
-- database role. Privileged = admin user, or a trusted DB role (service role / seeding).
create or replace function guard_profile() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if is_admin() or current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.id <> old.id or new.role <> old.role or new.status <> old.status
     or new.buyer_tier is distinct from old.buyer_tier
     or new.seller_kind is distinct from old.seller_kind then
    raise exception 'not allowed to change role, status or tier';
  end if;
  return new;
end $$;

create or replace function guard_stone() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if is_admin() or current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending_check';
    new.tier := 'open';
    new.check_note := null;
  else
    if new.status <> old.status or new.tier <> old.tier
       or new.check_note is distinct from old.check_note
       or new.seller_id <> old.seller_id then
      raise exception 'not allowed to change status, tier or check note';
    end if;
    -- Owner edit of a rejected stone is a resubmission.
    if old.status = 'rejected' then
      new.status := 'pending_check';
    end if;
  end if;
  return new;
end $$;

-- 3. reserve_stone with a per-buyer limit of 3 held reservations. The count uses the
-- reservation enquiries the function creates (no buyer id is added to stones).
create or replace function reserve_stone(stone uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s stones;
  enq uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved'
  ) then
    raise exception 'stone not available';
  end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select * into s from stones where id = stone for update;
  if not found or s.status <> 'verified' or (s.tier = 'collector' and not is_collector()) then
    raise exception 'stone not available';
  end if;
  if (select count(*) from enquiries e join stones x on x.id = e.stone_id
      where e.buyer_id = auth.uid() and e.message = 'Reservation request'
        and x.status = 'reserved') >= 3 then
    raise exception 'reservation limit reached';
  end if;
  update stones set status = 'reserved' where id = stone;
  insert into enquiries (stone_id, buyer_id, message)
  values (stone, auth.uid(), 'Reservation request') returning id into enq;
  return enq;
end $$;

-- 5. Pin search_path on the remaining security definer functions.
alter function is_admin() set search_path = public, pg_temp;
alter function is_collector() set search_path = public, pg_temp;
alter function is_approved_seller() set search_path = public, pg_temp;
alter function handle_new_user() set search_path = public, pg_temp;

-- 6. Computed field for PostgREST: select=id,seller_label
create function seller_label(s stones) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p.seller_kind = 'private' then 'UK Enterprises Collection'
              else 'Verified seller' end
  from profiles p where p.id = s.seller_id
$$;

revoke all on function seller_label(stones) from public;
grant execute on function seller_label(stones) to anon, authenticated;
