-- Spectating: while a game is in play, anyone signed in can see who's seated
-- at it (seat order, lives, still in or out — what the table shows anyway), so
-- they can watch it live. Lobby seats and finished games stay members-only.
-- rooms is readable by every signed-in user, so this doesn't recurse.
create policy "room_players_select_in_play"
  on public.room_players for select
  to authenticated
  using (
    exists (
      select 1 from public.rooms r
      where r.id = room_players.room_id
        and r.status = 'active'
    )
  );
