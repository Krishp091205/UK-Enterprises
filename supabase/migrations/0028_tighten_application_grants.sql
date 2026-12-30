-- Attack round, 30 Dec (day 2). Take away table rights that nobody uses on collector_applications,
-- so row security is no longer the only thing standing between a visitor and other people's applications.
--
-- The public apply form inserts a pending row (anon or signed-in). The admin reads the list with their own
-- signed-in client (RLS policy applications_admin_all), and approves or rejects through the service role.
-- So anon needs INSERT only, and signed-in users need INSERT and SELECT only; neither ever updates or deletes,
-- and anon never reads. Run after 0027.
revoke select, update, delete on public.collector_applications from anon;
revoke update, delete on public.collector_applications from authenticated;
