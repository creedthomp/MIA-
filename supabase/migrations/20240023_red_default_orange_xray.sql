-- Cup colors: Black is a Super Cup (the Shield), so it's no longer a table cup —
-- the everyday default is Red. The X-Ray Super Cup moves from red to orange
-- so it doesn't read as the default cup.

-- Table cups: black → red
alter table public.rooms drop constraint rooms_cup_color_check;
update public.rooms set cup_color = 'red' where cup_color = 'black';
alter table public.rooms
  alter column cup_color set default 'red',
  add constraint rooms_cup_color_check
    check (cup_color in ('yellow', 'pink', 'blue', 'silver', 'white', 'red'));

-- Super Cup id: red → orange (owned cups and this game's plays carry over)
alter table public.super_cup_uses drop constraint super_cup_uses_cup_id_check;
update public.super_cup_uses set cup_id = 'orange' where cup_id = 'red';
alter table public.super_cup_uses add constraint super_cup_uses_cup_id_check
  check (cup_id in ('gold', 'green', 'blue', 'orange', 'purple', 'black'));
update public.entitlements set item_id = 'supercup_orange' where item_id = 'supercup_red';

-- The free promo (20240020) grants the new id
create or replace function public.grant_free_super_cups()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.entitlements (user_id, item_id, source)
  select new.id, 'supercup_' || c.id, 'promo'
  from (values ('gold'), ('green'), ('blue'), ('orange'), ('purple'), ('black')) as c(id)
  on conflict (user_id, item_id) do nothing;
  return new;
end;
$$;
