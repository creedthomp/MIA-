-- Super Cups: a player may now play one of EACH Super Cup they own per game
-- (was one Super Cup in total). One super_cup_uses row per room, player and cup.
alter table public.super_cup_uses drop constraint super_cup_uses_pkey;
alter table public.super_cup_uses add primary key (room_id, user_id, cup_id);
