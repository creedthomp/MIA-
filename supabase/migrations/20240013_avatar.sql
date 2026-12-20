-- Player-chosen avatar: a skull from the sheet (assets/characters/skulls.ts)
-- and a tint (theme.ts avatarColor). Both null until the player picks one;
-- the client then derives a stable default from the user id.
-- 'mono' is the neutral: white on the dark theme, black on a light one.
alter table public.profiles
  add column if not exists avatar_skull text
    check (avatar_skull ~ '^skull-[0-9]{2}$'),
  add column if not exists avatar_tint text
    check (avatar_tint in ('mono', 'teal', 'magenta', 'amber', 'ash'));
