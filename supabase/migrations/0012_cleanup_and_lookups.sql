-- 1. One pending collector application per email (stops repeat submissions piling up).
-- A hosted database may already hold repeat pending rows: keep the newest per email, reject the rest.
update collector_applications a set status = 'rejected'
where a.status = 'pending' and exists (
  select 1 from collector_applications b
  where b.status = 'pending' and lower(b.email) = lower(a.email)
    and (b.created_at, b.id) > (a.created_at, a.id)
);
create unique index collector_applications_one_pending
  on collector_applications (lower(email)) where status = 'pending';

-- 2. Sellers may delete their own uploads that no stone uses (failed or removed listings).
create policy seller_delete_unused_files on storage.objects for delete to authenticated
  using (
    bucket_id in ('stone-photos', 'certificates')
    and (storage.foldername(objects.name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.stones s
      where s.seller_id = auth.uid()
        and (objects.name = any (s.photos) or s.certificate_path = objects.name)
    )
  );

-- 3. Sellers may remove their own listing while it is pending or rejected (never once it is live).
create policy stones_seller_delete on stones for delete
  using (seller_id = auth.uid() and is_approved_seller() and status in ('pending_check', 'rejected'));

-- 4. Email lookup for server code, replacing a page-by-page scan of every account.
create function public.find_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1
$$;
revoke all on function public.find_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_id_by_email(text) to service_role;
