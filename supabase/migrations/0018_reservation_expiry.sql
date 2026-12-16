-- Reservations expire: a reserved stone goes back on sale once its hold is older than p_hours
-- and no order was made for it. The hours come from RESERVATION_HOURS in src/lib/reservations.ts.
create or replace function release_expired_reservations(p_hours int) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  sid uuid;
  n int := 0;
begin
  if p_hours is null or p_hours < 1 then raise exception 'invalid hours'; end if;
  for sid in
    select s.id from stones s
    join enquiries e on e.stone_id = s.id and e.kind = 'reservation' and e.status in ('open', 'replied')
    where s.status = 'reserved' and e.created_at < now() - make_interval(hours => p_hours)
      and not exists (select 1 from orders o where o.stone_id = s.id and o.status <> 'paid_out')
    for update of s skip locked
  loop
    update stones set status = 'verified' where id = sid;
    update enquiries set status = 'closed'
      where stone_id = sid and kind = 'reservation' and status in ('open', 'replied');
    n := n + 1;
  end loop;
  return n;
end $$;

create index if not exists enquiries_open_reservations on enquiries (created_at)
  where kind = 'reservation' and status in ('open', 'replied');

revoke all on function release_expired_reservations(int) from public, anon, authenticated;
grant execute on function release_expired_reservations(int) to service_role;
