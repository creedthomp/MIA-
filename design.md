# MiA! — Design System (v2)

"Color-block arcade." The single source of truth in code is [`theme.ts`](theme.ts).
Every screen does `const C = COLORS;`, `const MONO = FONT.brand;` and (where it
has headings) `const DISPLAY = FONT.display;` at the top — change the brand here
and it propagates everywhere. Never hardcode a hex.

There are **two color profiles** (see [Color profiles](#color-profiles)):
**Arcade** (dark, default — documented first below) and **Classic** (light
paper + ink, matching miadicegame.com).

---

## Palette

| Role | Token | Hex | Use |
|------|-------|-----|-----|
| **Teal** | `accent` / `primary` / `ok` | `#1DB6BB` | **Primary buttons** (filled), links, active/current-turn ring, focus, "TRUTH", valid calls |
| **Magenta** | `secondary` / `danger` | `#DE1A62` | **Secondary buttons** (outline), Pull It, "LIE", life lost, error states |
| **Amber** | `warn` | `#F59F0C` | Mia, doubles, room codes, the "spark" accent, rewards |
| **Green** | `success` / `truth` | `#2FB35C` | Won, online dot, saved, honest verdict |
| **Red** | `lie` | `#EF4444` | Caught-lying verdict only |
| **Ink** | (base) | `#232222` | Warm near-black the surface ramp is built from |

**Buttons:** primary = filled `primary` (teal in Arcade, gold in Classic), text
`onPrimary`. Secondary = magenta outline (`secondary`), transparent fill. Active
pills/tabs and other filled accents = `accent` with `onAccent` text.

**Verdict exception:** the challenge reveal uses universal green (`truth`) / red
(`lie`) instead of the brand teal/magenta — the one spot where "correct vs wrong"
convention beats palette purity. Life-loss/pull-it elsewhere stay magenta `danger`.

**Tri-color usage:** every screen carries all three brand colors, not just teal.
The three-word wordmark ("Roll. Bluff. MiA!" / "Roll. Bluff. Win.") is set teal ·
magenta · amber, and step/number accents cycle the same order.

### Surfaces (warm near-blacks)
`bg #1b1a1a` → `surface #211f1f` → `surface2 #282525` → `elevated #302c2c` → `card #211f1f`
Borders: `border #333030`, `borderSoft #2a2828`, `edge #333030`

### Text (warm off-whites)
`fg #f5f2ee` · `fgMuted #a8a3a0` · `fgFaint #726d6a`

### Table felt (cool blue-black — deliberately distinct from the warm chrome)
`felt #171a1f` · `feltA #20242a` · `feltBorder #2b2f33` ·
`feltRing rgba(255,255,255,0.04)` · `rail #15181c` · `railEdge #2b2f33`

The table is a physical object, so it and everything drawn **on** it are the
same in both profiles: `onFelt #f2f4f6` · `onFeltMuted #a8adb2` ·
`onFeltFaint #8a9096` · `feltSeat #2a2e32` · `feltAccent #1db6bb` (teal on the
felt: turn ring, "your roll") · emote `bubble #f4f4f4` / `onBubble #141414` ·
`groundShadow` · `logoBadge #ffffff`. `TABLE_STYLES`, `NEON_SIGNS`, `DICE`
(ivory/graphite die faces, edges, pips) and `CUP_COLORS` are fixed too.

### State tints + overlays
`accentTint` (selected tile, current-turn plate) · `successTint` ("saved") ·
`truthTint`/`truthLine`, `lieTint`/`lieLine` (verdict chip) · `scrim` (modal
backdrop) · `switchTrack`/`switchThumb` · `panel` (brand panel beside auth forms)
· `onPrimaryMuted` (second line on a primary button).

### Color-block motif
The signature accent is a 3-segment strip (teal · magenta · amber) — used to cap
headers and hero cards. The three brand colors read as three players at the table.

---

## Color profiles

| Token | Arcade | Classic |
|------|--------|---------|
| `bg` | `#1b1a1a` | `#f5f3ee` paper |
| `surface` / `card` | `#211f1f` | `#fbfaf6` |
| `surface2` | `#282525` | `#eae6dc` paper-dim |
| `elevated` | `#302c2c` | `#ffffff` |
| `border` | `#333030` | `#1c1c1c` ink |
| `borderSoft` | `#2a2828` | `rgba(28,28,28,0.14)` paper-line |
| `edge` | `#333030` | `#3b3b3b` |
| `fg` / `fgMuted` / `fgFaint` | `#f5f2ee` / `#a8a3a0` / `#726d6a` | `#1c1c1c` / `#3b3b3b` / `#6b675f` |
| `accent` / `ok` | `#1db6bb` | `#267a7c` (teal, deepened for text on paper) |
| `primary` / `onPrimary` | `#1db6bb` / `#ffffff` | `#eda949` gold / `#1c1c1c` ink |
| `onAccent` | `#ffffff` | `#ffffff` |
| `secondary` / `danger` | `#de1a62` | `#c23670` (pink, deepened from `#DE4883`) |
| `warn` | `#f59f0c` | `#9a6412` gold-dark |
| `success` / `truth` | `#2fb35c` | `#1e7a42` |
| `lie` | `#ef4444` | `#c42b2b` |

Classic accents that are used as **text** are deepened so they hold ~4.5:1 on
paper; the site's bright teal/gold/pink would wash out. Primary buttons are the
site's gold with ink text.

**How the toggle works.** `COLORS` is one mutable object filled from
`PALETTES[id]` by `applyPalette(id)`. The choice is `palette` in the settings
slice (persisted to AsyncStorage as `mia.settings.palette`), hydrated before
the splash hides, and the root layout keys the navigator on it — so a toggle
remounts the tree and every render reads the new colors (the URL, and so the
route, is kept). The StatusBar and `avatarColor()` follow `colorScheme()`.
Toggles live in Settings → Appearance and on the landing header.

**Rule that makes it work:** read colors at render time. Never copy a color into
a module-level constant (`const ACCENT = COLORS.accent`) — it would keep the
profile that was active at import. If a static table needs a color, use a getter
(`get color() { return C.accent; }`).

---

## Type — the brochure fonts

- **Fredoka** (`FONT.display`, aliased `DISPLAY`) — rounded bold display face.
  Headings, titles, big numbers (scores, codes, claims), the wordmark, and
  button labels. Use weights 600–700.
- **Fira Sans** (`FONT.brand`, aliased `MONO`) — body copy and the small
  uppercase letter-spaced labels/eyebrows.

Every `Text`/`TextInput` sets a `fontFamily` — RN has no inherited default, so a
missing one renders the system font. (Nested spans inside a styled `Text`
inherit and don't need one.)

- **Web** loads both from the Google Fonts `<link>` in [`app/+html.tsx`](app/+html.tsx); `fontWeight` works normally.
- **Native** loads specific weights via `@expo-google-fonts/fredoka` and
  `@expo-google-fonts/fira-sans` in [`app/_layout.tsx`](app/_layout.tsx) (held
  behind the splash). `FONT.brand` is Fira Sans Regular and `FONT.display` is
  Fredoka SemiBold; the other loaded weights let iOS honor `fontWeight` within the
  family (Android synthesizes bold).

Labels are typically uppercase with letter-spacing; headings use tight negative
tracking.

---

## Conventions

- Inline `style` objects only — no `className`. Colors come from `C` (= `COLORS`), never hardcoded hex.
- Two palettes, one type scale, defined in `theme.ts`. Don't reintroduce per-file color literals; a new token goes in BOTH palettes.
- Semantic tokens over raw values: use `C.danger`, not `"#de1a62"`, so future rebrands stay one-file.
- Check new UI in both color profiles (Settings → Appearance).
