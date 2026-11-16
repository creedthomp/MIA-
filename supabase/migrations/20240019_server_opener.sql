-- The server deals the seats. When a room goes active, shuffle turn_order and
-- hand the first turn to seat 0, so current_turn_user_id is set from the
-- first moment of the game. Previously the host's client shuffled after
-- activation (initGameTurn), so the host picked the opener, and a host reload
-- during the first turn reshuffled the table.
--
-- Clients read the order from room_players.turn_order and the opener from
-- rooms.current_turn_user_id; the turn_order lock (20240018) then refuses any
-- client reshuffle, since current_turn_user_id is no longer null.

create or replace function public.rooms_start_turn_clock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    new.turn_started_at := now();

    update room_players rp
    set turn_order = dealt.seat
    from (
      select id, (row_number() over (order by random()) - 1)::int as seat
      from room_players
      where room_id = new.id
    ) dealt
    where rp.id = dealt.id;

    new.current_turn_user_id := (
      select user_id from room_players where room_id = new.id order by turn_order limit 1
    );
    new.previous_turn_user_id := null;
    new.current_declaration := null;
  end if;
  return new;
end $$;
