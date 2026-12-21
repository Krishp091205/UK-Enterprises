-- Saved stones (21 Dec): a signed-in, approved buyer keeps a list of stones to come back to.
-- Each buyer sees and changes only their own saves; a stone can be saved only while the buyer can see it in the
-- catalogue (listed_stones), so collector-tier stones stay out of open buyers' lists. At most 200 saves a buyer.

create table public.saved_stones (
  buyer_id uuid not null references public.profiles on delete cascade,
  stone_id uuid not null references public.stones on delete cascade,
  created_at timestamptz not null default now(),
  primary key (buyer_id, stone_id)
);
create index saved_stones_stone on public.saved_stones (stone_id);

alter table public.saved_stones enable row level security;

create policy saved_read_own on public.saved_stones for select to authenticated
  using (buyer_id = auth.uid());
create policy saved_insert_own on public.saved_stones for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'buyer' and p.status = 'approved')
    and exists (select 1 from public.listed_stones l where l.id = stone_id and l.status in ('verified', 'reserved'))
  );
create policy saved_delete_own on public.saved_stones for delete to authenticated
  using (buyer_id = auth.uid());

revoke all on public.saved_stones from public, anon, authenticated;
grant select, insert, delete on public.saved_stones to authenticated;

create function public.saved_stones_limit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('saved:' || new.buyer_id::text));
  if (select count(*) from saved_stones where buyer_id = new.buyer_id) >= 200 then
    raise exception 'saved stones limit reached';
  end if;
  new.created_at := now();
  return new;
end $$;
revoke all on function public.saved_stones_limit() from public, anon, authenticated;

create trigger saved_stones_limit before insert on public.saved_stones
  for each row execute function public.saved_stones_limit();
