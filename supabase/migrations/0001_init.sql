-- UK Enterprises marketplace: schema, RLS, triggers, storage.

create type user_role as enum ('buyer', 'seller', 'admin');
create type buyer_tier as enum ('open', 'collector');
create type seller_kind as enum ('open', 'private');
create type approval_status as enum ('pending', 'approved', 'rejected');
create type stone_tier as enum ('open', 'collector');
create type stone_category as enum ('diamond', 'gem', 'pearl', 'artificial');
create type stone_nature as enum ('natural', 'lab_grown', 'artificial');
create type stone_clarity as enum ('FL','IF','VVS1','VVS2','VS1','VS2','SI1','SI2','I1','I2','I3');
create type stone_status as enum ('pending_check', 'verified', 'rejected', 'reserved', 'sold');
create type enquiry_status as enum ('open', 'replied', 'closed');
create type order_status as enum ('awaiting_payment', 'paid', 'payout_pending', 'paid_out');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  role user_role not null default 'buyer',
  buyer_tier buyer_tier,
  seller_kind seller_kind,
  full_name text,
  business_name text,
  status approval_status not null default 'pending'
);

create table stones (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references profiles on delete restrict,
  title text not null,
  tier stone_tier not null default 'open',
  category stone_category not null,
  nature stone_nature not null,
  carat numeric not null check (carat > 0),
  clarity stone_clarity,
  colour text,
  cut text,
  price_inr bigint check (price_inr is null or price_inr >= 0),
  photos text[] not null default '{}',
  certificate_path text,
  status stone_status not null default 'pending_check',
  check_note text,
  created_at timestamptz not null default now()
);

create table enquiries (
  id uuid primary key default gen_random_uuid(),
  stone_id uuid not null references stones on delete cascade,
  buyer_id uuid not null references profiles on delete cascade,
  message text not null default '',
  admin_reply text,
  status enquiry_status not null default 'open',
  created_at timestamptz not null default now()
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  stone_id uuid not null references stones on delete restrict,
  buyer_id uuid not null references profiles on delete restrict,
  amount_inr bigint not null check (amount_inr >= 0),
  commission_inr bigint not null check (commission_inr >= 0),
  status order_status not null default 'awaiting_payment',
  payment_ref text,
  created_at timestamptz not null default now()
);

create table collector_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  business_name text not null,
  city text not null,
  note text,
  status approval_status not null default 'pending',
  created_at timestamptz not null default now()
);

-- Role helpers (security definer so policies on profiles do not recurse).
create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and status = 'approved')
$$;

create function is_collector() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles
    where id = auth.uid() and role = 'buyer' and buyer_tier = 'collector' and status = 'approved')
$$;

create function is_approved_seller() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles
    where id = auth.uid() and role = 'seller' and status = 'approved')
$$;

-- Self-signup creates a profile. Only buyer/seller roles, open tier/kind are honoured;
-- admin and collector are set later through the service role.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r user_role := case when meta->>'role' = 'seller' then 'seller' else 'buyer' end;
begin
  insert into profiles (id, role, buyer_tier, seller_kind, full_name, business_name, status)
  values (
    new.id, r,
    case when r = 'buyer' then 'open'::buyer_tier end,
    case when r = 'seller' then 'open'::seller_kind end,
    meta->>'full_name', meta->>'business_name',
    case when r = 'buyer' then 'approved'::approval_status else 'pending'::approval_status end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Users may not change their own role/status/tier/kind. Admin and the service role
-- (auth.uid() is null) may.
create function guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if;
  if new.id <> old.id or new.role <> old.role or new.status <> old.status
     or new.buyer_tier is distinct from old.buyer_tier
     or new.seller_kind is distinct from old.seller_kind then
    raise exception 'not allowed to change role, status or tier';
  end if;
  return new;
end $$;

create trigger guard_profile before update on profiles
  for each row execute function guard_profile();

-- Stones: non-admins always insert as pending_check/open and cannot change status, tier
-- or check_note. reserve_stone sets app.stone_internal to bypass for its own update.
create function guard_stone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin()
     or current_setting('app.stone_internal', true) = 'on' then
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
  end if;
  return new;
end $$;

create trigger guard_stone before insert or update on stones
  for each row execute function guard_stone();

-- Atomically reserve a verified stone the caller may see; returns the enquiry id.
create function reserve_stone(stone uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s stones;
  enq uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved'
  ) then
    raise exception 'stone not available';
  end if;
  select * into s from stones where id = stone for update;
  if not found or s.status <> 'verified' or (s.tier = 'collector' and not is_collector()) then
    raise exception 'stone not available';
  end if;
  perform set_config('app.stone_internal', 'on', true);
  update stones set status = 'reserved' where id = stone;
  perform set_config('app.stone_internal', 'off', true);
  insert into enquiries (stone_id, buyer_id, message)
  values (stone, auth.uid(), 'Reservation request') returning id into enq;
  return enq;
end $$;

revoke all on function reserve_stone(uuid) from public, anon;
grant execute on function reserve_stone(uuid) to authenticated;

-- Orders for the caller's stones, without buyer_id or payment reference.
create view seller_orders as
  select o.id, o.stone_id, o.amount_inr, o.commission_inr, o.status, o.created_at
  from orders o join stones s on s.id = o.stone_id
  where s.seller_id = auth.uid();

revoke all on seller_orders from public, anon;
grant select on seller_orders to authenticated;

-- RLS
alter table profiles enable row level security;
alter table stones enable row level security;
alter table enquiries enable row level security;
alter table orders enable row level security;
alter table collector_applications enable row level security;

create policy profiles_read on profiles for select
  using (id = auth.uid() or is_admin());
create policy profiles_update_own on profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_update on profiles for update
  using (is_admin()) with check (is_admin());

create policy stones_public_read on stones for select
  using (status in ('verified', 'reserved') and tier = 'open');
create policy stones_collector_read on stones for select
  using (status in ('verified', 'reserved') and tier = 'collector' and is_collector());
create policy stones_seller_read on stones for select using (seller_id = auth.uid());
create policy stones_admin_all on stones for all using (is_admin()) with check (is_admin());
create policy stones_seller_insert on stones for insert
  with check (seller_id = auth.uid() and is_approved_seller());
create policy stones_seller_update on stones for update
  using (seller_id = auth.uid() and is_approved_seller() and status in ('pending_check', 'rejected'))
  with check (seller_id = auth.uid());

create policy enquiries_buyer_read on enquiries for select using (buyer_id = auth.uid());
create policy enquiries_buyer_insert on enquiries for insert
  with check (buyer_id = auth.uid() and exists (
    select 1 from stones where id = stone_id) and exists (
    select 1 from profiles where id = auth.uid() and role = 'buyer' and status = 'approved'));
create policy enquiries_admin_all on enquiries for all using (is_admin()) with check (is_admin());

create policy orders_buyer_read on orders for select using (buyer_id = auth.uid());
create policy orders_admin_all on orders for all using (is_admin()) with check (is_admin());

create policy applications_insert on collector_applications for insert
  to anon, authenticated with check (status = 'pending');
create policy applications_admin_all on collector_applications for all
  using (is_admin()) with check (is_admin());

-- Anonymous visitors touch only stones (via RLS) and collector_applications (insert).
revoke all on orders from anon;
revoke all on profiles from anon;
revoke all on enquiries from anon;

-- Storage
insert into storage.buckets (id, name, public) values
  ('stone-photos', 'stone-photos', false),
  ('certificates', 'certificates', false);

create policy photos_read on storage.objects for select to authenticated
  using (bucket_id = 'stone-photos');
create policy photos_seller_write on storage.objects for insert to authenticated
  with check (bucket_id = 'stone-photos' and is_approved_seller()
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_admin_all on storage.objects for all to authenticated
  using (bucket_id = 'stone-photos' and is_admin()) with check (bucket_id = 'stone-photos' and is_admin());

-- certificates: no buyer access; reached only through server-created signed URLs.
create policy certs_seller_write on storage.objects for insert to authenticated
  with check (bucket_id = 'certificates' and is_approved_seller()
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy certs_seller_read on storage.objects for select to authenticated
  using (bucket_id = 'certificates' and (storage.foldername(name))[1] = auth.uid()::text);
create policy certs_admin_all on storage.objects for all to authenticated
  using (bucket_id = 'certificates' and is_admin()) with check (bucket_id = 'certificates' and is_admin());
