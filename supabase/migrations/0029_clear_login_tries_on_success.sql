-- Day 4 hardening: release an email's recent sign-in tries once its password is proven correct.
--
-- login_allowed (0017) counts every sign-in try under a key for 15 minutes and never clears it, so a real
-- user's own repeated logins, or a flood of failed guesses aimed at their email, push the per-email key
-- (password|<email>, cap 50) toward the lockout that then also stops the real user. Clearing that key, and
-- the per-address-plus-email key, after a correct password cannot help an attacker (it needs the real
-- password), and it frees the legitimate user. The per-address total (the bare address key) is left in place,
-- so guesses spread across many emails from one address are still capped.
create or replace function clear_login_tries(p_keys text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from login_attempts where key = any(p_keys);
end $$;

revoke all on function clear_login_tries(text[]) from public, anon, authenticated;
grant execute on function clear_login_tries(text[]) to service_role;
