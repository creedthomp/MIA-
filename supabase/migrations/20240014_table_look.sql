-- Room cosmetics: the felt and the cup everyone at the table sees.
-- Ids match utils/tableLook.ts; colors live in theme.ts. The host picks them
-- in the lobby (rooms_update_host_only RLS); quick-match rooms are randomized
-- by the client at creation.
alter table public.rooms
  add column if not exists table_style text not null default 'charcoal'
    check (table_style in ('poker', 'charcoal', 'burgundy', 'navy')),
  add column if not exists cup_color text not null default 'black'
    check (cup_color in ('yellow', 'pink', 'blue', 'silver', 'white', 'black'));

-- 20240012 narrowed client updates to `status`; the look is host-editable too.
grant update (table_style, cup_color) on public.rooms to authenticated;
