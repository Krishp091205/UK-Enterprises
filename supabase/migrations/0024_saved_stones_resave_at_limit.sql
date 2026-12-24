-- Saved stones (21 Dec night): saving a stone that is already saved counts as saved, also at the 200 limit.
-- Before, the limit trigger ran before the duplicate check, so a buyer at 200 who pressed Save again on a saved
-- stone saw "You can keep up to 200 saved stones" instead of nothing happening.
create or replace function public.saved_stones_limit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('saved:' || new.buyer_id::text));
  -- Already saved: let the primary key refuse it (23505), which the app treats as saved.
  if exists (select 1 from saved_stones where buyer_id = new.buyer_id and stone_id = new.stone_id) then
    return new;
  end if;
  if (select count(*) from saved_stones where buyer_id = new.buyer_id) >= 200 then
    raise exception 'saved stones limit reached';
  end if;
  new.created_at := now();
  return new;
end $$;
revoke all on function public.saved_stones_limit() from public, anon, authenticated;
