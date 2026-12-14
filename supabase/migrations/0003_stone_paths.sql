-- Storage paths on a stone must live in the seller's own folder, so a seller cannot
-- point certificate_path/photos at another seller's file and get it signed.
create function guard_stone_paths() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  p text;
  prefix text := new.seller_id::text || '/';
begin
  if is_admin() or current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.certificate_path is not null and new.certificate_path <> ''
     and left(new.certificate_path, length(prefix)) <> prefix then
    raise exception 'certificate_path must be inside the seller folder';
  end if;
  foreach p in array coalesce(new.photos, '{}') loop
    if p is not null and p <> '' and left(p, length(prefix)) <> prefix then
      raise exception 'photo path must be inside the seller folder';
    end if;
  end loop;
  return new;
end $$;

create trigger guard_stone_paths before insert or update on stones
  for each row execute function guard_stone_paths();
