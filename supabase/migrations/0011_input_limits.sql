-- Length limits on user-entered text. The app already checks these, but anyone with the
-- public anon key can write to these tables through the Supabase API directly, so the
-- database enforces them too. NOT VALID: applies to every new or changed row without
-- failing on any older rows already in a hosted database.

alter table collector_applications
  add constraint collector_applications_lengths check (
    char_length(full_name) <= 200 and char_length(email) <= 200 and char_length(phone) <= 200
    and char_length(business_name) <= 200 and char_length(city) <= 200
    and (note is null or char_length(note) <= 1000)
  ) not valid;

alter table enquiries
  add constraint enquiries_lengths check (
    char_length(message) <= 1000 and (admin_reply is null or char_length(admin_reply) <= 1000)
  ) not valid;

alter table profiles
  add constraint profiles_lengths check (
    (full_name is null or char_length(full_name) <= 200)
    and (business_name is null or char_length(business_name) <= 200)
  ) not valid;

alter table stones
  add constraint stones_lengths check (
    char_length(title) <= 200
    and (colour is null or char_length(colour) <= 100)
    and (cut is null or char_length(cut) <= 100)
    and (check_note is null or char_length(check_note) <= 1000)
    and cardinality(photos) <= 6
    and carat <= 1000
    and (price_inr is null or price_inr <= 1000000000000)
  ) not valid;

-- handle_new_user copies sign-up names straight from user metadata, which a caller sets
-- freely through the Auth API. Trim them to the profile limits instead of failing sign-up.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r user_role := case when meta->>'role' = 'seller' then 'seller' else 'buyer' end;
begin
  insert into profiles (id, role, buyer_tier, seller_kind, full_name, business_name, status)
  values (
    new.id, r,
    case when r = 'buyer' then 'open'::buyer_tier end,
    case when r = 'seller' then 'open'::seller_kind end,
    left(meta->>'full_name', 200), left(meta->>'business_name', 200),
    case when r = 'buyer' then 'approved'::approval_status else 'pending'::approval_status end
  );
  return new;
end $$;
