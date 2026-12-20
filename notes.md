# Mia — Notes

---

## Game Rules

### Overview
2–6 players (source of truth: miadicegame.com + the printed rules sheet). Collect 5 strikes and you're eliminated — the app stores this as 5 `lives` counting down. Players take turns rolling two dice under a cup, peeking privately, and declaring a value. You can lie. The next player can challenge the claim before taking their turn. Last player remaining wins.

### Reading a Roll
Always read the higher die first. Rolling a 2 and a 6 = **62**, not 26.

### Roll Hierarchy (low to high)
1. Normal rolls (31 through 65), highest number wins
2. Doubles (11, 22, 33, 44, 55, 66) — beat any normal roll; higher doubles beat lower
3. **21 (Mia)** — beats everything, the best roll in the game

### Turn Order
- A random player starts each game
- Play goes in a circle; each claim must **meet or beat** the previous one (ties allowed)
- If your actual roll meets or beats the previous claim you can state it honestly; if not, you must bluff higher — or **own up**: show your dice and take **1 strike**; the next seat opens a fresh round (`concede-roll`, after an are-you-sure)
- **MiA! chain:** after a MiA! claim the next player may still claim MiA! (a tie), until someone challenges

### Lying & Bluffing
- You are not required to be honest — but you can never claim lower than the current call
- A claim counts as honest if the real roll **meets or beats** it

### Challenging ("Pulling It")
Before picking up the cup on your turn, you may "pull it" — lift the cup to reveal the previous player's actual roll. Whoever loses the challenge loses exactly **one point (1 strike)** — never more. (The older printed brochure had a caught liar take 2; the app's rule is 1, enforced in `resolve-challenge` and `utils/challenge.ts`.)
- **Bluff caught** (real roll is below the claim) → the bluffer takes **1 strike**, and the challenger rolls next
- **Challenge wrong** (real roll meets or beats the claim) → the challenger takes **1 strike** and passes the cup (the next player rolls)

### After a Strike
- The score **resets** — the player who rolls next starts fresh, no minimum to beat

### Elimination
A player at 0 lives is out. Game ends when one player remains.

### Roll history
- The **History** dropdown (top right of the table, `RollHistory`) lists this game's calls, pulls and strikes, grouped by round, newest first. It's built from the broadcasts this client has seen, so it starts when you open the table.

### Turn clock & leaving
- Each turn has a **30 second** clock (`utils/turnClock.ts`, mirrored as `TURN_SECONDS` in `_shared/turns.ts`). Run it out and you take **1 strike**; the round restarts with the next seat.
- The server owns the clock (`rooms.turn_started_at`). Every client reports an overdue turn to `turn-timeout`; the server checks its own clock and only the first report lands (`claimTimeout`). A round after a challenge starts its clock once the reveal has played.
- The server deals the seats: when a room goes active, a trigger shuffles `turn_order` and sets `current_turn_user_id` (20240019). The game screen always loads its starting state from the server.
- Backing out of a lobby gives up your seat (delete-own-row policy, lobby only). Rooms only take new players while in the lobby with a free seat (20240018).
- Leaving mid-game asks to confirm, then eliminates you (`handle-disconnect`, called on yourself). The table sees a "left the table" banner. You can still come back to watch: the hub's card switches to **Watch your game** (`fetchMyLiveGame`).
- A dropped connection does **not** eliminate you: your seat stays, your turns run out on the clock (1 strike each), and you can come back any time while you have strikes left — the hub's Play tab shows **Rejoin your game**. (The old host presence check that eliminated a player after 2 minutes away is gone.)
- Broadcasts are fire-and-forget, so the game screen also checks the server's turn every 4s and resyncs if it stays out of step for two checks (a missed broadcast) — no more "the cup is with me" on a stale screen.

### Spectating
- Anyone signed in can watch a game in play: enter a started game's code in **Join with Code**, or tap **Watch** on a Quick Match under **Live now** on the Play tab. Private rooms aren't listed.
- `room_players` is readable by everyone once a room has left the lobby (20240021). Spectators get no emote tray and don't report the turn clock; eliminated players stay seated and watch the rest of the game.

### Super Cups (optional mode)
Purchasable one-shot powers (`utils/superCups.ts`, priced in `_shared/catalog.ts` as `supercup_<id>`). The Gold Cup is never sold alone: it comes only in `bundle_supercups`, which grants all six (`create-checkout` refuses `supercup_gold`, and the bundle once all six are owned). Bought once via Stripe and owned permanently (`entitlements`). Each player may play **each Super Cup they own once per game**, on **their own turn**, only at tables with **Super Cups** mode on (`rooms.super_cups`): private rooms where the host picked it, and **Super Cup Match** (`rooms.type = 'quickmatch_super'`), a matchmade pool of its own. Regular Quick Match is always Classic. Super Cups games are never ranked. The server checks ownership, the mode, the turn, and the once-per-cup-per-game rule (`super_cup_uses`, primary key room + player + cup). Gold, Green, Red and Black go through `use-super-cup`; Blue and Purple are played with the call through `declare-roll`.

Turns are tracked server-side (`rooms.current_turn_user_id`, `previous_turn_user_id`, `current_declaration`, `turn_direction`, written only in `_shared/turns.ts`). `roll-dice`, `declare-roll`, `use-super-cup` and `resolve-challenge` all reject out-of-turn calls. `declare-roll` picks the next player, and `resolve-challenge` / `handle-disconnect` pick the next round's opener.
- **Gold — Jackpot** (before rolling): roll is MiA! or 3-1, 50/50.
- **Green — Sure Thing** (before rolling): roll is a random double.
- **Blue — Hot Potato** (instead of rolling, needs a call): call blind and hand the cup to any player. The dice under the cup become your claim.
- **Orange — X-Ray** (before deciding, needs a call): you alone see the dice under the cup.
- **Purple — Reverse** (when declaring): play direction flips after your call, and stays flipped into later rounds.
- **Black — Shield** (arm on your turn, secret): the next challenge you lose costs no strike.

Every play except Black is announced to the table.

---

## Tech Stack — Deep Dives

### Expo (SDK 52+)
Expo is a framework built on top of React Native that lets you write one JavaScript/TypeScript codebase and compile it to native iOS, Android, and web apps. It handles the build tooling, native module linking, and over-the-air updates so you don't have to touch Xcode or Android Studio for most things. SDK 52 is the current stable release as of 2025/2026 and includes the New Architecture (JSI) by default, which makes native bridge calls significantly faster.

### Expo Router (v3)
File-based routing for Expo apps — the same mental model as Next.js but for mobile + web. Each file in the `app/` directory becomes a route. Supports nested layouts, dynamic segments (`[roomId].tsx`), and tab navigators. Crucially, it renders the same routes on web (as a SPA) and on mobile (as native stack/tab navigation), so one routing setup covers all platforms.

### Supabase
An open-source Firebase alternative built on PostgreSQL. It bundles several services:
- **Database** — Postgres with a full REST and GraphQL API auto-generated from your schema
- **Auth** — Email/password, OAuth (Google, Apple, etc.), magic links, phone OTP
- **Realtime** — WebSocket-based subscriptions. Two modes relevant here: *Broadcast* (fast ephemeral pub/sub for game events) and *Presence* (tracks who is online in a channel, great for lobbies)
- **Edge Functions** — Serverless Deno functions that run close to the user; used for server-authoritative game logic
- **Row Level Security (RLS)** — Postgres policies that enforce who can read/write which rows, enforced at the database level

For Mia specifically: game rooms are Realtime broadcast channels, player state is Postgres, and challenge resolution (who loses lives) is validated in Edge Functions so clients can't cheat.

### TypeScript
A statically-typed superset of JavaScript. Catches type mismatches at compile time rather than runtime. In a multiplayer game where game state is passed between client, server, and database, TypeScript prevents entire categories of bugs (wrong field name, missing property, wrong value type). Supabase can generate TypeScript types directly from your database schema via CLI, so your DB types and app types stay in sync automatically.

### Styling (inline styles + design tokens)
All screens use React Native's built-in `style` prop with plain JavaScript objects. A `C` constant at the top of each file holds the full design token set (colors, etc.), and a `MONO` constant provides the monospace font string. This approach works identically on iOS, Android, and web with no build-time processing, and avoids the web-compatibility bugs that NativeWind v4 introduced. NativeWind and Tailwind have been removed from the project.

### Zustand
A minimal state management library for React. Unlike Redux, there's no boilerplate — you define a store as a plain object with actions, and components subscribe to only the slices they need. For Mia, Zustand holds transient UI state (current player's view, pending declarations, animation state) while Supabase holds the authoritative game state. The two are kept in sync via Supabase Realtime subscriptions that write into the Zustand store.

---

## Database Schema (Draft)

```sql
-- players / users handled by Supabase Auth (auth.users)

rooms
  id          uuid primary key
  code        text unique          -- short join code e.g. "ABC123"
  status      text                 -- 'lobby' | 'active' | 'finished'
  created_at  timestamptz

room_players
  id          uuid primary key
  room_id     uuid references rooms
  user_id     uuid references auth.users
  lives       int default 5
  turn_order  int
  is_active   bool default true    -- false = eliminated

game_events
  id          uuid primary key
  room_id     uuid references rooms
  user_id     uuid references auth.users
  type        text                 -- 'roll_declared' | 'challenge' | 'life_lost' | 'restart'
  payload     jsonb                -- event-specific data
  created_at  timestamptz
```

Game state during an active round is handled via Supabase Realtime broadcast (ephemeral, not stored). Only significant events (life changes, game over) are persisted to `game_events`.

---

## Folder Guide

| Folder | What lives here |
|--------|-----------------|
| `app/` | Screens — every file is a route (Expo Router: filename = URL) |
| `components/` | Reusable UI pieces shared across multiple screens |
| `services/` | Code that talks to Supabase or manages global state (has side effects) |
| `utils/` | Pure game rule logic — no network calls, no state, fully unit-tested |
| `supabase/` | The backend: SQL migrations and Deno edge functions |
| `types/` | TypeScript type definitions shared across the whole codebase |

**`services/` vs `utils/`** — the key distinction: `services/` files make network calls or mutate state; `utils/` files are pure functions that just take inputs and return outputs. You can call a `utils/` function without a Supabase connection.

---

## Leaderboard & Ranking

**Ranked = classic Quick Match only** (`rooms.type = 'quickmatch'`). Private games never affect trophies (prevents collusion/farming), and neither does Super Cup Match (paid powers). Room type can't be changed by clients, and a constraint ties `super_cups` to it for matchmade rooms, so nobody can switch a ranked game's mode.

### Tables (migrations `20240010`–`20240012`)
- `player_stats` — `trophies`, `games_ranked`, `wins`, `streak`, `best_streak`. World-readable to authenticated (the ladder); **no client write policy** — only the finalize edge function (service role) writes.
- `match_results` — per-game placement/delta history (feeds a future "this month" view). Read own only.
- `friendships` — `requester_id`/`addressee_id`/`status` (`pending`|`accepted`). Insert must be `pending`; only the addressee can accept; either party can delete.
- `profiles.friend_code` — short shareable code (generated lazily client-side).
- `rooms.ranked_finalized` — idempotency guard so scoring runs once.

### Scoring (`utils/ranking.ts`, mirrored in `finalize-ranked-match`)
Placement, not win/lose: your delta = (players you outlast − players who outlast you) × `K` (8). Scales with lobby size, so a 6-player win (+40) ≫ a 2-player win (+8). Losses are **softened** (halved) and clamped to your **tier floor** (you can't drop out of a tier). Winner gets a **streak bonus**: +5 per win past the 2nd, capped +25. (MiA!-win bonus is a planned follow-up — needs a game-logic flag.)

### Tiers — the Bluffer's Ladder
Mark → Fibber → Bluffer → Hustler → Shark → Con Artist (floors 0/300/700/1200/1800/2500). The current global **#1 is "MIA"** (king-of-the-hill) and gets an exclusive 👑 crown emote appended to their in-game picker (`fetchIsMia`).

### Friends
Add by **friend code** (auto-accepts if a mutual request already exists) or **"+ Add" from the ranked game-over screen**. Global + Friends leaderboards share one row component; the Friends board includes you + accepted friends (0-game friends show at 0).

### Security model (why this can't be cheated) — see `20240012`
Trophies are only ever written by the service-role finalize function. It derives the **winner from `room_players.is_active`**, which is authoritative because clients can only update `turn_order` (column-restricted grant) — never `is_active`/`lives`. Finalize requires **exactly one active player** before awarding anything (a host flipping `status` early scores nothing). Placement order comes from `game_events`, but clients can only insert their **own** rows and finalize dedups on the *first* elimination per user, so a player can only ever worsen their own standing. An atomic `ranked_finalized` claim makes it run once even though every client fires it on `GAME_OVER`.
