-- Attack check, 21 Dec: tighten table rights that the site never uses.
-- Supabase's default rights give visitors (anon) and signed-in users (authenticated) TRUNCATE, TRIGGER and
-- REFERENCES on every table in public. Row security does not apply to TRUNCATE. The Supabase API offers no way to
-- send one, so this is not open today, but nothing in the site needs these rights, so they are taken away.

do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p') loop
    execute format('revoke truncate, references, trigger on public.%I from anon, authenticated', t.relname);
  end loop;
end $$;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- seller_orders is read-only: no writes, and filters from a request cannot run before its own seller filter.
revoke insert, update, delete on public.seller_orders from public, anon, authenticated;
alter view public.seller_orders set (security_barrier = true);

-- Payment settings are read by signed-in people only (policy in 0014); visitors need no rights on the table.
revoke all on public.payment_settings from anon;
