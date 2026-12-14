-- Harden stone path guard: reject any path containing '..' (traversal).
create or replace function guard_stone_paths() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  p text;
  prefix text := new.seller_id::text || '/';
begin
  if is_admin() or current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.certificate_path is not null and new.certificate_path <> ''
     and (left(new.certificate_path, length(prefix)) <> prefix or position('..' in new.certificate_path) > 0) then
    raise exception 'certificate_path must be inside the seller folder';
  end if;
  foreach p in array coalesce(new.photos, '{}') loop
    if p is not null and p <> ''
       and (left(p, length(prefix)) <> prefix or position('..' in p) > 0) then
      raise exception 'photo path must be inside the seller folder';
    end if;
  end loop;
  return new;
end $$;
