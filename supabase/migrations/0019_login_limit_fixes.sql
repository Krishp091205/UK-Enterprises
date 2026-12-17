-- Sign-in limit fixes (17 Dec firewall check).
-- 1. A refused try is no longer recorded, so someone who keeps retrying while locked out is let in
--    15 minutes after their earlier tries, instead of each retry pushing the lockout back again.
-- 2. login_succeeded lets the server take a successful sign-in back off the counts, so signing in and out
--    of several accounts (demo accounts, a shared college or office network) no longer locks people out.
-- 3. An index on the time column, so clearing old tries doesn't read the whole table on every sign-in.

create index if not exists login_attempts_at on login_attempts (at);

create or replace function login_allowed(p_key text, p_max int) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('login:' || p_key));
  delete from login_attempts where at < now() - interval '15 minutes';
  select count(*) into n from login_attempts where key = p_key;
  if n >= p_max then return false; end if;
  insert into login_attempts (key) values (p_key);
  return true;
end $$;

-- p_clear true: drop every recent try under the key (the account's own count: only the right password gets here).
-- p_clear false: drop only the newest try (the connection's count: earlier wrong tries for other accounts still count).
create or replace function login_succeeded(p_key text, p_clear boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('login:' || p_key));
  if p_clear then
    delete from login_attempts where key = p_key;
  else
    delete from login_attempts where ctid = (
      select ctid from login_attempts where key = p_key order by at desc limit 1);
  end if;
end $$;

revoke all on function login_allowed(text, int) from public, anon, authenticated;
grant execute on function login_allowed(text, int) to service_role;
revoke all on function login_succeeded(text, boolean) from public, anon, authenticated;
grant execute on function login_succeeded(text, boolean) to service_role;
