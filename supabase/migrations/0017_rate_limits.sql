-- Rate limits, enforced by the database so a script calling the API directly is held to them too.

-- Enquiries: at most 20 a buyer can send in an hour (reservations have their own cap of 3).
create or replace function enquiry_rate_limit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.kind <> 'enquiry' then return new; end if;
  -- Serialise each buyer's inserts so parallel requests can't all slip under the limit.
  perform pg_advisory_xact_lock(hashtext('enquiry_rate:' || new.buyer_id::text));
  if (select count(*) from enquiries
      where buyer_id = new.buyer_id and kind = 'enquiry' and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'enquiry rate limit reached';
  end if;
  return new;
end $$;

drop trigger if exists enquiries_rate_limit on enquiries;
create trigger enquiries_rate_limit before insert on enquiries
  for each row execute function enquiry_rate_limit();

create index if not exists enquiries_buyer_created on enquiries (buyer_id, created_at);

-- Sign-in tries: the server records each try under a hashed key (address, or address plus email)
-- and asks whether the key is still under its limit for the last 15 minutes.
create table if not exists login_attempts (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_key_at on login_attempts (key, at);
alter table login_attempts enable row level security; -- no policies: only the function below touches it
revoke all on table login_attempts from anon, authenticated;

create or replace function login_allowed(p_key text, p_max int) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('login:' || p_key));
  delete from login_attempts where at < now() - interval '15 minutes';
  select count(*) into n from login_attempts where key = p_key;
  insert into login_attempts (key) values (p_key);
  return n < p_max;
end $$;

revoke all on function login_allowed(text, int) from public, anon, authenticated;
grant execute on function login_allowed(text, int) to service_role;
revoke all on function enquiry_rate_limit() from public, anon, authenticated;

-- New listings: at most 40 a seller can add in an hour. Admin and server inserts are not counted.
create or replace function stone_rate_limit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or auth.uid() <> new.seller_id then return new; end if;
  perform pg_advisory_xact_lock(hashtext('stone_rate:' || new.seller_id::text));
  if (select count(*) from stones
      where seller_id = new.seller_id and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'listing rate limit reached';
  end if;
  return new;
end $$;

drop trigger if exists stones_rate_limit on stones;
create trigger stones_rate_limit before insert on stones
  for each row execute function stone_rate_limit();
create index if not exists stones_seller_created on stones (seller_id, created_at);

-- Seller applications: anyone may apply without signing in, so cap visitors' applications across the whole site at 50 new ones an hour
-- to keep a script from flooding the admin list. The server also limits each address to 5 in 15 minutes.
create or replace function application_rate_limit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.role() is null or auth.role() = 'service_role' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('application_rate'));
  if (select count(*) from collector_applications where created_at > now() - interval '1 hour') >= 50 then
    raise exception 'application rate limit reached';
  end if;
  return new;
end $$;

drop trigger if exists applications_rate_limit on collector_applications;
create trigger applications_rate_limit before insert on collector_applications
  for each row execute function application_rate_limit();
create index if not exists collector_applications_created on collector_applications (created_at);

revoke all on function stone_rate_limit() from public, anon, authenticated;
revoke all on function application_rate_limit() from public, anon, authenticated;
