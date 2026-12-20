-- Super Cups: purchasable one-shot powers (gold, green, blue, red, purple,
-- black — see utils/superCups.ts). Owning one is a permanent `entitlements`
-- row ('supercup_<id>'). Each player may play ONE Super Cup per game, on
-- their own turn, and only in rooms where the host turned the mode on.

-- Game mode. Private rooms only — quick match (ranked) always plays classic,
-- which also keeps quick-match members (rooms_update_quickmatch_members) from
-- switching it on.
alter table public.rooms
  add column if not exists super_cups boolean not null default false,
  add constraint rooms_super_cups_private_only check (not super_cups or type = 'private');

grant update (super_cups) on public.rooms to authenticated;

-- Server-tracked turn state, written only by edge functions (20240012 limits
-- client updates on rooms to granted columns, so these stay server-only).
-- current_turn_user_id is null until the first call of the game; the opener
-- is then the active seat with the lowest turn_order.
alter table public.rooms
  add column if not exists current_turn_user_id  uuid references auth.users on delete set null,
  add column if not exists previous_turn_user_id uuid references auth.users on delete set null,
  add column if not exists current_declaration   int,
  add column if not exists turn_direction        smallint not null default 1
    check (turn_direction in (1, -1));

-- The one Super Cup a player spent this game (primary key = one per game).
-- A Black Cup shield sits with consumed = false while armed; resolve-challenge
-- flips it when it saves a life.
create table if not exists public.super_cup_uses (
  room_id    uuid not null references public.rooms on delete cascade,
  user_id    uuid not null references auth.users on delete cascade,
  cup_id     text not null check (cup_id in ('gold', 'green', 'blue', 'red', 'purple', 'black')),
  consumed   boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- Edge functions only (service role). No client policies, and no grants —
-- an armed shield is secret.
alter table public.super_cup_uses enable row level security;
revoke all on public.super_cup_uses from anon, authenticated;
