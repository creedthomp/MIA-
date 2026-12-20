-- Guards on what clients may write to rooms / room_players directly.
-- Edge functions (service_role) are exempt; every check below applies only
-- when the request comes from a client (anon / authenticated JWT).

create or replace function public.is_client_request() returns boolean
language sql stable as $$
  select coalesce(auth.role(), '') in ('anon', 'authenticated');
$$;

-- ── Joining ──────────────────────────────────────────────────────────────
-- A client may only send room_id + user_id (not lives / is_active /
-- turn_order), only into a lobby, and only while there's a free seat. The
-- capacity count runs as definer: room_players RLS hides a room's rows from
-- someone who isn't in it yet. The room row lock serialises concurrent joins.
revoke insert on public.room_players from anon, authenticated;
grant  insert (room_id, user_id) on public.room_players to authenticated;

create or replace function public.room_players_guard_join() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if not public.is_client_request() then return new; end if;

  select status, max_players into r from rooms where id = new.room_id for update;
  if not found then raise exception 'Room not found'; end if;
  if r.status <> 'lobby' then raise exception 'Game has already started'; end if;
  if (select count(*) from room_players where room_id = new.room_id) >= r.max_players then
    raise exception 'Room is full';
  end if;
  return new;
end $$;

drop trigger if exists room_players_guard_join on public.room_players;
create trigger room_players_guard_join
  before insert on public.room_players
  for each row execute function public.room_players_guard_join();

-- ── Leaving a lobby ──────────────────────────────────────────────────────
-- A player can take their own seat back while the room is still a lobby.
-- (Mid-game leaving goes through handle-disconnect.)
create policy "room_players_delete_own_in_lobby"
  on public.room_players for delete
  to authenticated
  using (
    auth.uid() = user_id
    and room_id in (select id from public.rooms where status = 'lobby')
  );

-- ── Seat order ───────────────────────────────────────────────────────────
-- The host shuffles turn_order once at game start (initGameTurn). After the
-- first turn is handed out, a reshuffle would let the host pick who sits
-- after whom, so it's locked.
create or replace function public.room_players_guard_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_client_request() then return new; end if;
  if exists (
    select 1 from rooms
    where id = new.room_id
      and (status = 'finished' or current_turn_user_id is not null)
  ) then
    raise exception 'Seat order is locked once play has started';
  end if;
  return new;
end $$;

drop trigger if exists room_players_guard_update on public.room_players;
create trigger room_players_guard_update
  before update on public.room_players
  for each row execute function public.room_players_guard_update();

-- ── Room settings & status ───────────────────────────────────────────────
-- Clients (host, or any quick-match member) may change a room only while
-- it's a lobby, and the only status move they may make is lobby → active
-- with at least 2 players. Without this, a losing quick-match player could
-- set 'finished' (or back to 'lobby') mid-game and void the ranked result,
-- and a host could flip Super Cups on mid-game. Ending a game is the edge
-- functions' job.
create or replace function public.rooms_guard_client_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_client_request() then return new; end if;
  if old.status <> 'lobby' then
    raise exception 'The room can''t be changed once the game has started';
  end if;
  if new.status not in ('lobby', 'active') then
    raise exception 'Only the server can end a game';
  end if;
  if new.status = 'active'
     and (select count(*) from room_players where room_id = new.id) < 2 then
    raise exception 'Need at least 2 players';
  end if;
  return new;
end $$;

drop trigger if exists rooms_guard_client_update on public.rooms;
create trigger rooms_guard_client_update
  before update on public.rooms
  for each row execute function public.rooms_guard_client_update();

-- ── Game events ──────────────────────────────────────────────────────────
-- Written only by edge functions; finalize-ranked-match reads them for
-- placements, so clients (who never insert them) shouldn't be able to.
drop policy if exists "game_events_insert_own" on public.game_events;
