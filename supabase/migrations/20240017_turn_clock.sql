-- Turn clock: when the current turn began. A player who runs out the clock
-- takes a strike (turn-timeout edge function). Written by edge functions
-- (_shared/turns.ts) and, for a game's first turn, by the trigger below.
-- Clients can't write it: their rooms grant is update(status) only.
alter table public.rooms add column if not exists turn_started_at timestamptz;

create or replace function public.rooms_start_turn_clock() returns trigger
language plpgsql as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    new.turn_started_at := now();
  end if;
  return new;
end $$;

drop trigger if exists rooms_start_turn_clock on public.rooms;
create trigger rooms_start_turn_clock
  before update of status on public.rooms
  for each row execute function public.rooms_start_turn_clock();
