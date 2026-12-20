-- Playtest promo: every account owns all six Super Cups for free.
-- Grants are ordinary entitlements tagged source = 'promo', so the server
-- (spendSuperCup) and the client (Shop, in-game tray) need no changes.
-- To end the promo, run supabase/snippets/end_free_super_cups.sql.

create or replace function public.grant_free_super_cups()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.entitlements (user_id, item_id, source)
  select new.id, 'supercup_' || c.id, 'promo'
  from (values ('gold'), ('green'), ('blue'), ('red'), ('purple'), ('black')) as c(id)
  on conflict (user_id, item_id) do nothing;
  return new;
end;
$$;

-- New accounts: fires after handle_new_user creates the profile
create or replace trigger profiles_grant_free_super_cups
  after insert on public.profiles
  for each row execute procedure public.grant_free_super_cups();

-- Existing accounts
insert into public.entitlements (user_id, item_id, source)
select p.id, 'supercup_' || c.id, 'promo'
from public.profiles p
cross join (values ('gold'), ('green'), ('blue'), ('red'), ('purple'), ('black')) as c(id)
on conflict (user_id, item_id) do nothing;
