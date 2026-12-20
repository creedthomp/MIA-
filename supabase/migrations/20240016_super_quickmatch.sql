-- Super Cup Match: quick match with Super Cups on, never ranked.
--
-- It's its own room type rather than quickmatch + super_cups = true, because
-- any quick-match member can update the room (rooms_update_quickmatch_members)
-- and super_cups is a client-updatable column. Clients can't update `type`, so
-- the constraint below pins a quick-match room's mode for its whole life.
-- finalize-ranked-match only scores type = 'quickmatch', so these never count.
alter table public.rooms drop constraint rooms_type_check;
alter table public.rooms add constraint rooms_type_check
  check (type in ('private', 'quickmatch', 'quickmatch_super'));

alter table public.rooms drop constraint rooms_super_cups_private_only;
alter table public.rooms add constraint rooms_super_cups_matches_type
  check (type = 'private' or super_cups = (type = 'quickmatch_super'));

drop policy "rooms_update_quickmatch_members" on public.rooms;
create policy "rooms_update_quickmatch_members"
  on public.rooms for update
  to authenticated
  using (
    type in ('quickmatch', 'quickmatch_super')
    and id in (
      select room_id from public.room_players where user_id = auth.uid()
    )
  );
