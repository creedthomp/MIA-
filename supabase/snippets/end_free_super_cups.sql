-- Ends the free Super Cups promo (migration 20240020). Run once, against the
-- cloud project, when Super Cups should go back to being paid:
--   supabase db query --linked -f supabase/snippets/end_free_super_cups.sql
-- Then add this as a new migration so local and fresh databases match.
-- Purchased cups (source = 'stripe') are untouched.

drop trigger if exists profiles_grant_free_super_cups on public.profiles;
drop function if exists public.grant_free_super_cups();
delete from public.entitlements where source = 'promo' and item_id like 'supercup_%';
