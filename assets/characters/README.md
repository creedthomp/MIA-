# Character art — skull avatars

Players are represented by one of 20 monochrome skulls (pirate, viking, crown,
jester, astronaut, …). The same skull is the player's profile picture (hub
header, lobby list) and their character in the seat frame at the table.

- `skulls.ts` — **generated**; path data for every skull, each on its own
  square viewBox. Rendered by `components/SkullAvatar.tsx` via react-native-svg
  and tinted at render time via `avatarColor` in `theme.ts`. The `mono` tint
  is the neutral: bone on the dark theme, ink on a light one.
- Source sheet: `scripts/skull-art/skulls-sheet.svg` (Illustrator export, one
  fused compound path). Regenerate after editing it:

  ```bash
  node scripts/skull-art/split.mjs --sheet   # also writes docs/art-ref/skulls-*.png
  ```

## Which skull a player gets

Players pick a skull and a tint in Settings → Avatar; the choice is stored on
`profiles.avatar_skull` / `avatar_tint` (migration `20240013_avatar.sql`).
Until they pick, `resolveAvatar` in `utils/avatar.ts` derives a stable default
from the user id, so every client agrees without a round trip.

Seats read `characterId` + `tint` on the `TablePlayer` passed into `GameTable2`;
the game screen sets them from each player's resolved avatar. Any seat without a
known skull id still renders the filler bust silhouette.
