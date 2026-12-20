import { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  SafeAreaView,
  Platform,
  useWindowDimensions,
  ScrollView,
  Switch,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useStore } from "@/services/store";
import { supabase } from "@/services/supabase";
import { createRoom, joinByCode, findOrJoinQuickMatch } from "@/services/roomService";
import { startCheckout, fetchEntitlements, hasFreeSuperCups } from "@/services/purchases";
import { fetchGlobalLeaderboard, fetchMyStats, fetchFriendsLeaderboard, fetchGlobalRank, type LeaderRow, type MyStats } from "@/services/leaderboard";
import { getOrCreateFriendCode, addFriendByCode, fetchIncomingRequests, acceptRequest, removeFriendship, type FriendRequest } from "@/services/friends";
import { getTier } from "@/utils/ranking";
import { resolveAvatar, AVATAR_TINT_IDS, type AvatarTint } from "@/utils/avatar";
import { SkullAvatar } from "@/components/SkullAvatar";
import { LiveGames } from "@/components/LiveGames";
import { SKULL_IDS, type SkullId } from "@/assets/characters/skulls";
import { CupArt } from "@/components/game2/CupArt";
import { BUNDLE_ONLY_SUPER_CUPS, SUPER_CUP_BUNDLE_ID, SUPER_CUP_IDS, SUPER_CUPS, ownsAllSuperCups, superCupItemId } from "@/utils/superCups";
import { TURN_SECONDS } from "@/utils/turnClock";

import { COLORS, CUP_COLORS, FONT, PALETTE_IDS, PALETTE_NAMES, SUPER_CUP_TINTS, avatarColor } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

type Tab = "play" | "shop" | "rules" | "leaderboard" | "settings";

const TABS: { id: Tab; label: string }[] = [
  { id: "play",        label: "Play" },
  { id: "shop",        label: "Shop" },
  { id: "rules",       label: "Rules" },
  { id: "leaderboard", label: "Leaderboard" },
  { id: "settings",    label: "Settings" },
];

// Quick Match submenu — each mode is its own matchmaking pool. `color` is a
// getter so it's read at render (the palette toggle mutates COLORS).
const QUICK_MODES = [
  { type: "quickmatch",       loading: "quick",      label: "Classic",    get color() { return C.secondary; }, ranked: true,  blurb: "Pure dice and bluffing. Counts toward trophies and the leaderboard." },
  { type: "quickmatch_super", loading: "superQuick", label: "Super Cups", get color() { return C.warn; },      ranked: false, blurb: "Play each Super Cup you own once per game." },
] as const;

// ── Tab bar ──────────────────────────────────────────────────────
function TabBar({ active, onSelect }: { active: Tab; onSelect: (t: Tab) => void }) {
  return (
    <View style={{
      flexDirection: "row", flexShrink: 0,
      paddingHorizontal: 16, paddingVertical: 10, gap: 6,
      borderBottomWidth: 1, borderBottomColor: C.borderSoft,
    }}>
      {TABS.map((t) => {
        const on = active === t.id;
        return (
          <TouchableOpacity
            key={t.id}
            onPress={() => onSelect(t.id)}
            style={{
              paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999,
              backgroundColor: on ? C.accent : "transparent",
              borderWidth: 1, borderColor: on ? C.accent : C.border,
            }}
          >
            <Text style={{
              fontFamily: MONO, fontSize: 12,
              color: on ? C.onAccent : C.fgMuted,
              fontWeight: on ? "600" : "400",
            }}>
              {t.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ── Rules tab ────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 28 }}>
      <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 12 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function RuleRow({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={{ flexDirection: "row", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.borderSoft }}>
      <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgFaint, flex: 1 }}>{label}</Text>
      <Text style={{ fontFamily: MONO, fontSize: 12, color: accent ? C.accent : C.fg, fontWeight: "600", flex: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}

function RulesTab() {
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 28, paddingBottom: 56 }}>
      <Text style={{ fontFamily: MONO, fontSize: 11, letterSpacing: 4, color: C.accent, textTransform: "uppercase", marginBottom: 8 }}>
        How to play
      </Text>
      <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.fg, letterSpacing: -0.5, marginBottom: 32 }}>
        The Rules
      </Text>

      <Section title="Overview">
        <Text style={{ fontFamily: MONO, fontSize: 14, lineHeight: 23, color: C.fgMuted, marginBottom: 14 }}>
          One player at a time, each roll is a secret, each claim is a gamble — and the only thing the table knows for sure is that someone, eventually, is lying.
          {"\n\n"}Be the last player remaining. Collect 5 strikes and you're eliminated.
        </Text>
        <RuleRow label="Players" value="2 or more" />
        <RuleRow label="Equipment" value="2 dice + 1 cup" />
        <RuleRow label="Turn order" value="Sequential around the table" />
        <RuleRow label="Turn clock" value={`${TURN_SECONDS}s — run out, take 1 strike`} />
      </Section>

      <Section title="How it works">
        <Text style={{ fontFamily: MONO, fontSize: 14, lineHeight: 23, color: C.fgMuted, marginBottom: 10 }}>
          Roll both dice under your cup. Hide the result. State the roll to the table — maybe you tell the truth… maybe you don't.
          {"\n\n"}Each claim must meet or beat the one before it. If your actual roll meets or beats the previous claim, you can state it honestly. If it doesn't — <Text style={{ color: C.fg, fontStyle: "italic" }}>you must bluff</Text>, or show your dice and take 1 strike (−1).
          {"\n\n"}Around and around it goes, the numbers climb until someone decides they've heard enough and challenges the claim.
        </Text>
      </Section>

      <Section title="Dice ranking — low to high">
        <RuleRow label="Non-doubles" value="31, 32, 41 … 64, 65" />
        <RuleRow label="Doubles" value="11, 22, 33, 44, 55, 66" />
        <RuleRow label="MiA! · 21" value="Beats everything" accent />
        <Text style={{ fontFamily: MONO, fontSize: 13, lineHeight: 21, color: C.fgFaint, marginTop: 12 }}>
          Always state the higher number first. Any double beats every non-double.
        </Text>
      </Section>

      <Section title="Challenging">
        <Text style={{ fontFamily: MONO, fontSize: 14, lineHeight: 23, color: C.fgMuted, marginBottom: 14 }}>
          The next player may challenge the current roll — <Text style={{ color: C.fg, fontWeight: "600" }}>Pull It</Text>. The cup is lifted to reveal the truth. Whoever loses the challenge takes exactly <Text style={{ color: C.fg, fontWeight: "600" }}>1 strike (−1)</Text>, never more.
        </Text>
        <RuleRow label="Bluff caught" value="Bluffer takes 1 strike (−1), challenger rolls" accent />
        <RuleRow label="Challenge wrong" value="Challenger takes 1 strike (−1), passes the cup" />
        <Text style={{ fontFamily: MONO, fontSize: 13, lineHeight: 21, color: C.fgFaint, marginTop: 12 }}>
          After a challenge the board resets — no minimum to beat.
        </Text>
      </Section>

      <Section title="MiA! — the special roll">
        <Text style={{ fontFamily: MONO, fontSize: 14, lineHeight: 23, color: C.fgMuted }}>
          If you roll 21, you may immediately declare "MiA!"{"\n\n"}
          The next player can still roll MiA!, creating a chain until someone is challenged.
        </Text>
      </Section>

      <View style={{ borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, padding: 22 }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.accent, textTransform: "uppercase", marginBottom: 12 }}>
          The spirit of the game
        </Text>
        <Text style={{ fontFamily: MONO, fontSize: 14, lineHeight: 23, color: C.fgMuted, fontStyle: "italic" }}>
          "MiA! rewards patience, punishes greed, and never forgets a good story. It's the game where the quietest player at the table can walk away with the win, where a ridiculous claim somehow goes unchallenged, and where someone inevitably says 'There's no way that's true' right before taking their fifth strike."{"\n\n"}
          THE DICE NEVER LIE.{"\n"}The players, however, are under no such obligation.
        </Text>
      </View>
    </ScrollView>
  );
}

// ── Leaderboard tab ──────────────────────────────────────────────
function TierBadge({ trophies, size = 11 }: { trophies: number; size?: number }) {
  const tier = getTier(trophies);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: tier.color }} />
      <Text style={{ fontFamily: MONO, fontSize: size, letterSpacing: 1, color: tier.color, textTransform: "uppercase" }}>
        {tier.name}
      </Text>
    </View>
  );
}

// One leaderboard row. `showMiaCrown` labels the global #1 as "MIA".
function LeaderRow({ row, index, isMe, showMiaCrown }: { row: LeaderRow; index: number; isMe: boolean; showMiaCrown?: boolean }) {
  const isMia = showMiaCrown && index === 0;
  return (
    <View
      style={{
        flexDirection: "row", alignItems: "center",
        paddingVertical: 11, paddingHorizontal: 14,
        borderRadius: 10, marginBottom: 6,
        backgroundColor: isMe ? C.surface2 : "transparent",
        borderWidth: isMe ? 1 : 0, borderColor: C.accent,
      }}
    >
      <Text style={{ fontFamily: DISPLAY, fontSize: 14, fontWeight: "700", color: index < 3 ? C.warn : C.fgFaint, width: 34 }}>
        {isMia ? "👑" : `#${index + 1}`}
      </Text>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: DISPLAY, fontSize: 15, fontWeight: "600", color: C.fg }} numberOfLines={1}>
          {isMe ? "You" : row.displayName}
        </Text>
        {isMia ? (
          <Text style={{ fontFamily: MONO, fontSize: 11, letterSpacing: 1, color: C.secondary, textTransform: "uppercase" }}>
            👑 MIA
          </Text>
        ) : (
          <TierBadge trophies={row.trophies} />
        )}
      </View>
      <Text style={{ fontFamily: DISPLAY, fontSize: 16, fontWeight: "700", color: C.fg }}>
        {row.trophies}
      </Text>
    </View>
  );
}

// Manage friends (code, requests) + the friends-only ranked board.
function FriendsView({ userId }: { userId: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<LeaderRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = () => setTick((t) => t + 1);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [c, reqs, board] = await Promise.all([
        getOrCreateFriendCode(userId),
        fetchIncomingRequests(userId),
        fetchFriendsLeaderboard(userId),
      ]);
      if (!alive) return;
      setCode(c); setRequests(reqs); setFriends(board); setLoading(false);
    })();
    return () => { alive = false; };
  }, [userId, tick]);

  async function add() {
    if (input.trim().length < 4) return;
    setBusy(true); setNotice(null);
    const { error } = await addFriendByCode(input, userId);
    setBusy(false);
    if (error) { setNotice(error); return; }
    setInput(""); setNotice("Sent! They'll appear here once accepted."); reload();
  }

  function copyCode() {
    const nav = (globalThis as { navigator?: { clipboard?: { writeText?: (s: string) => void } } }).navigator;
    if (code) nav?.clipboard?.writeText?.(code);
  }

  if (loading) {
    return <View style={{ padding: 40, alignItems: "center" }}><ActivityIndicator color={C.accent} /></View>;
  }

  return (
    <>
      {/* Your friend code */}
      <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 18, marginBottom: 14 }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 8 }}>
          Your friend code
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: "700", color: C.fg, letterSpacing: 6 }}>{code ?? "—"}</Text>
          {Platform.OS === "web" && (
            <TouchableOpacity onPress={copyCode} style={{ borderWidth: 1, borderColor: C.border, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 14 }}>
              <Text style={{ fontFamily: MONO, fontSize: 12, color: C.accent }}>Copy</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Add by code */}
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 8 }}>
        <TextInput
          value={input}
          onChangeText={(t) => { setInput(t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)); setNotice(null); }}
          placeholder="Enter a friend's code"
          placeholderTextColor={C.fgFaint}
          autoCapitalize="characters"
          autoCorrect={false}
          style={{ flex: 1, backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.border, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, color: C.fg, fontFamily: MONO, fontSize: 15, letterSpacing: 2 }}
        />
        <TouchableOpacity
          onPress={add}
          disabled={busy || input.trim().length < 4}
          style={{ backgroundColor: C.accent, borderRadius: 10, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", opacity: busy || input.trim().length < 4 ? 0.5 : 1 }}
        >
          {busy ? <ActivityIndicator color={C.onAccent} size="small" /> : <Text style={{ fontFamily: DISPLAY, color: C.onAccent, fontWeight: "700", fontSize: 14 }}>Add</Text>}
        </TouchableOpacity>
      </View>
      {notice && <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgMuted, marginBottom: 12 }}>{notice}</Text>}

      {/* Incoming requests */}
      {requests.length > 0 && (
        <View style={{ marginTop: 12, marginBottom: 4 }}>
          <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.warn, textTransform: "uppercase", marginBottom: 8 }}>
            Requests ({requests.length})
          </Text>
          {requests.map((req) => (
            <View key={req.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8 }}>
              <Text style={{ fontFamily: MONO, flex: 1, fontSize: 15, color: C.fg }} numberOfLines={1}>{req.fromName}</Text>
              <TouchableOpacity onPress={async () => { await acceptRequest(req.id); reload(); }} style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
                <Text style={{ fontFamily: MONO, fontSize: 12, color: C.accent }}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={async () => { await removeFriendship(req.id); reload(); }} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
                <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgFaint }}>Decline</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {/* Friends ranked board */}
      <View style={{ height: 1, backgroundColor: C.borderSoft, marginVertical: 18 }} />
      {friends.length <= 1 ? (
        <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgFaint, textAlign: "center", marginTop: 8 }}>
          Add friends by code to see how you stack up.
        </Text>
      ) : (
        friends.map((r, i) => (
          <LeaderRow key={r.userId} row={r} index={i} isMe={r.userId === userId} />
        ))
      )}
    </>
  );
}

function LeaderboardTab() {
  const { user } = useStore();
  const [board, setBoard] = useState<"global" | "friends">("global");
  const [rows, setRows] = useState<LeaderRow[]>([]);
  const [mine, setMine] = useState<MyStats | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [b, my] = await Promise.all([
        fetchGlobalLeaderboard(100),
        user ? fetchMyStats(user.id) : Promise.resolve(null),
      ]);
      if (!alive) return;
      setRows(b);
      setMine(my);
      setLoading(false);
      // Exact rank (accurate even when you're outside the top 100)
      if (my && my.gamesRanked > 0) {
        const rank = await fetchGlobalRank(my.trophies);
        if (alive) setMyRank(rank);
      }
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const Pill = ({ id, label }: { id: "global" | "friends"; label: string }) => {
    const on = board === id;
    return (
      <TouchableOpacity
        onPress={() => setBoard(id)}
        style={{ flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: "center", backgroundColor: on ? C.accent : "transparent", borderWidth: 1, borderColor: on ? C.accent : C.border }}
      >
        <Text style={{ fontFamily: MONO, fontSize: 12, color: on ? C.onAccent : C.fgMuted, fontWeight: on ? "700" : "400" }}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 28, paddingBottom: 56 }}>
      <Text style={{ fontFamily: MONO, fontSize: 11, letterSpacing: 4, color: C.accent, textTransform: "uppercase", marginBottom: 8 }}>
        {board === "global" ? "Global ladder" : "Your friends"}
      </Text>
      <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.fg, letterSpacing: -0.5, marginBottom: 18 }}>
        Leaderboard
      </Text>

      {/* Global / Friends toggle */}
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 22 }}>
        <Pill id="global" label="Global" />
        <Pill id="friends" label="Friends" />
      </View>

      {board === "friends" ? (
        user ? <FriendsView userId={user.id} /> : null
      ) : loading ? (
        <View style={{ padding: 40, alignItems: "center" }}><ActivityIndicator color={C.accent} /></View>
      ) : (
        <>
          {/* Your standing */}
          <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 18, marginBottom: 24 }}>
            {mine && mine.gamesRanked > 0 ? (
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <TierBadge trophies={mine.trophies} size={12} />
                  <Text style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: "700", color: C.fg, letterSpacing: -1, marginTop: 6 }}>
                    {mine.trophies} <Text style={{ fontSize: 15, fontWeight: "600", color: C.fgFaint }}>trophies</Text>
                  </Text>
                  <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgMuted, marginTop: 4 }}>
                    {mine.wins}W · {mine.gamesRanked} played{mine.streak >= 2 ? ` · ${mine.streak}🔥` : ""}
                  </Text>
                </View>
                {myRank != null && (
                  <View style={{ alignItems: "center" }}>
                    <Text style={{ fontFamily: MONO, fontSize: 10, color: C.fgFaint, letterSpacing: 1 }}>RANK</Text>
                    <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.accent }}>#{myRank}</Text>
                  </View>
                )}
              </View>
            ) : (
              <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgMuted, lineHeight: 18 }}>
                Play a <Text style={{ color: C.accent }}>Classic Quick Match</Text> to join the ladder. Super Cups and private games don't count.
              </Text>
            )}
          </View>

          {rows.length === 0 ? (
            <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgFaint, textAlign: "center", marginTop: 12 }}>
              No ranked games yet — be the first.
            </Text>
          ) : (
            rows.map((r, i) => (
              <LeaderRow key={r.userId} row={r} index={i} isMe={user?.id === r.userId} showMiaCrown />
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

// ── Shop tab ─────────────────────────────────────────────────────
// Cosmetic catalog. Front-end only for now — "Buy" is stubbed until
// payments are wired (see the Stripe / IAP notes in the PR discussion).
// `itemId` must match a key in supabase/functions/_shared/catalog.ts (the
// server sets the real price). A null itemId is a free default (owned).
const SHOP_CUPS: { itemId: string | null; name: string; tint: string; price: string | null }[] = [
  { itemId: null,         ...CUP_COLORS.black,  price: null },
  { itemId: "cup_yellow", ...CUP_COLORS.yellow, price: "$1.00" },
  { itemId: "cup_pink",   ...CUP_COLORS.pink,   price: "$1.00" },
  { itemId: "cup_blue",   ...CUP_COLORS.blue,   price: "$1.00" },
  { itemId: "cup_silver", ...CUP_COLORS.silver, price: "$1.00" },
  { itemId: "cup_white",  ...CUP_COLORS.white,  price: "$1.00" },
];

const SHOP_EMOTES: { itemId: string; emoji: string; label: string; price: string }[] = [
  { itemId: "emote_royalty", emoji: "👑", label: "Royalty",   price: "$1.00" },
  { itemId: "emote_fire",    emoji: "🔥", label: "On fire",   price: "$1.00" },
  { itemId: "emote_clown",   emoji: "🤡", label: "Clown",     price: "$1.00" },
  { itemId: "emote_dead",    emoji: "💀", label: "Dead",      price: "$1.00" },
  { itemId: "emote_cap",     emoji: "🧢", label: "Cap",       price: "$1.00" },
  { itemId: "emote_target",  emoji: "🎯", label: "Called it", price: "$1.00" },
];

// Display only — the charged prices are supercup_* / bundle_supercups in catalog.ts
const SUPER_CUP_PRICE = "$1.99";
const SUPER_CUP_BUNDLE_PRICE = "$7.99";

// The in-game cup, as it sits on the felt
function CupSwatch({ tint }: { tint: string }) {
  return (
    <View style={{ alignItems: "center", marginBottom: 12 }}>
      <CupArt tint={tint} scale={0.62} />
      {/* Ground shadow */}
      <View style={{ width: 46, height: 5, borderRadius: 3, backgroundColor: C.groundShadow, marginTop: 1 }} />
    </View>
  );
}

function BuyButton({ price, loading, onPress }: { price: string; loading?: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={loading}
      style={{ marginTop: 12, alignSelf: "stretch", backgroundColor: C.primary, borderRadius: 8, paddingVertical: 8, alignItems: "center", opacity: loading ? 0.7 : 1 }}
    >
      {loading
        ? <ActivityIndicator color={C.onPrimary} size="small" />
        : <Text style={{ fontFamily: DISPLAY, color: C.onPrimary, fontWeight: "700", fontSize: 14 }}>{price}</Text>}
    </TouchableOpacity>
  );
}

function OwnedChip() {
  return (
    <View style={{ marginTop: 12, alignSelf: "stretch", borderWidth: 1, borderColor: C.success, borderRadius: 8, paddingVertical: 7, alignItems: "center" }}>
      <Text style={{ fontFamily: MONO, fontSize: 11, letterSpacing: 1, color: C.success }}>OWNED</Text>
    </View>
  );
}

// Shown instead of a buy button for cups sold only in the bundle
function BundleOnlyChip() {
  return (
    <View style={{ marginTop: 12, alignSelf: "stretch", borderWidth: 1, borderColor: C.warn, borderRadius: 8, paddingVertical: 7, alignItems: "center" }}>
      <Text style={{ fontFamily: MONO, fontSize: 11, letterSpacing: 1, color: C.warn }}>BUNDLE ONLY</Text>
    </View>
  );
}

function ShopTab() {
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [freeCups, setFreeCups] = useState(false);

  useEffect(() => {
    fetchEntitlements().then(setOwned);
    hasFreeSuperCups().then(setFreeCups);
  }, []);

  async function buy(itemId: string) {
    setNotice(null);
    setBusy(itemId);
    const { error } = await startCheckout(itemId);
    setBusy(null);
    // On web this redirects away; an error means checkout couldn't start
    // (e.g. payments not configured yet).
    if (error) setNotice(error);
  }

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 28, paddingBottom: 56 }}>
      <Text style={{ fontFamily: MONO, fontSize: 11, letterSpacing: 4, color: C.warn, textTransform: "uppercase", marginBottom: 8 }}>
        Cups, powers & emotes
      </Text>
      <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.fg, letterSpacing: -0.5, marginBottom: 20 }}>
        Shop
      </Text>

      {notice && (
        <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.warn, borderRadius: 10, padding: 14, marginBottom: 24 }}>
          <Text style={{ fontFamily: MONO, fontSize: 12, color: C.warn, lineHeight: 18 }}>{notice}</Text>
        </View>
      )}

      <Section title="Cups">
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
          {SHOP_CUPS.map((cup) => {
            const isOwned = cup.itemId === null || owned.has(cup.itemId);
            return (
              <View key={cup.name} style={{ width: "48%", marginBottom: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 16, alignItems: "center" }}>
                <CupSwatch tint={cup.tint} />
                <Text style={{ fontFamily: DISPLAY, fontSize: 15, fontWeight: "600", color: C.fg }}>{cup.name}</Text>
                {isOwned || !cup.price || !cup.itemId
                  ? <OwnedChip />
                  : <BuyButton price={cup.price} loading={busy === cup.itemId} onPress={() => buy(cup.itemId!)} />}
              </View>
            );
          })}
        </View>
      </Section>

      <Section title="Super Cups">
        <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgMuted, lineHeight: 17, marginBottom: 14 }}>
          One-shot powers. Yours to keep once bought — play each one you own once
          per game, on your turn, at tables with Super Cups mode on.
        </Text>
        {freeCups && (
          <Text style={{ fontFamily: MONO, fontSize: 11, color: C.success, lineHeight: 17, marginBottom: 14 }}>
            Free for now — all six are yours to try.
          </Text>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
          {SUPER_CUP_IDS.map((id) => {
            const itemId = superCupItemId(id);
            const cup = SUPER_CUPS[id];
            return (
              <View key={id} style={{ width: "48%", marginBottom: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 16, alignItems: "center" }}>
                <CupSwatch tint={SUPER_CUP_TINTS[id]} />
                <Text style={{ fontFamily: DISPLAY, fontSize: 15, fontWeight: "600", color: C.fg }}>{cup.name}</Text>
                <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.warn, textTransform: "uppercase", marginTop: 2 }}>{cup.title}</Text>
                <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgMuted, lineHeight: 16, textAlign: "center", marginTop: 6 }}>{cup.blurb}</Text>
                <View style={{ flex: 1 }} />
                {owned.has(itemId)
                  ? <OwnedChip />
                  : BUNDLE_ONLY_SUPER_CUPS.includes(id)
                    ? <BundleOnlyChip />
                    : <BuyButton price={SUPER_CUP_PRICE} loading={busy === itemId} onPress={() => buy(itemId)} />}
              </View>
            );
          })}
        </View>
        <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.warn, borderRadius: 14, padding: 16, alignItems: "center" }}>
          <View style={{ flexDirection: "row", justifyContent: "center", marginBottom: 4 }}>
            {SUPER_CUP_IDS.map((id) => <CupArt key={id} tint={SUPER_CUP_TINTS[id]} scale={0.45} />)}
          </View>
          <Text style={{ fontFamily: DISPLAY, fontSize: 15, fontWeight: "600", color: C.fg }}>Super Cups Bundle</Text>
          <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgMuted, lineHeight: 16, textAlign: "center", marginTop: 6 }}>
            All six Super Cups, including the Gold Cup — only sold here.
          </Text>
          {ownsAllSuperCups(owned)
            ? <OwnedChip />
            : <BuyButton price={SUPER_CUP_BUNDLE_PRICE} loading={busy === SUPER_CUP_BUNDLE_ID} onPress={() => buy(SUPER_CUP_BUNDLE_ID)} />}
        </View>
      </Section>

      <Section title="Emotes">
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
          {SHOP_EMOTES.map((em) => {
            const isOwned = owned.has(em.itemId);
            return (
              <View key={em.itemId} style={{ width: "48%", marginBottom: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 16, alignItems: "center" }}>
                <Text style={{ fontSize: 34, marginBottom: 8 }}>{em.emoji}</Text>
                <Text style={{ fontFamily: DISPLAY, fontSize: 15, fontWeight: "600", color: C.fg }}>{em.label}</Text>
                {isOwned
                  ? <OwnedChip />
                  : <BuyButton price={em.price} loading={busy === em.itemId} onPress={() => buy(em.itemId)} />}
              </View>
            );
          })}
        </View>
      </Section>

      <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgFaint, lineHeight: 18, textAlign: "center", marginTop: 8 }}>
        Cups and emotes are cosmetic. Super Cups only work at Super Cups tables.
      </Text>
    </ScrollView>
  );
}

// ── Avatar picker ────────────────────────────────────────────────
// Skull grid + tint row. Each tap saves straight to the profile — there's
// nothing to type, so a Save button would only add a step.
function AvatarPicker({ userId }: { userId: string }) {
  const { profile, setProfile } = useStore();
  const avatar = resolveAvatar(profile ?? { id: userId });
  const color = avatarColor(avatar.tint);
  const [error, setError] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  // 5 columns inside the 24px-padded, 560px-max content column
  const cell = Math.floor((Math.min(width, 560) - 48 - 4 * 8) / 5);

  async function save(patch: { avatar_skull?: SkullId; avatar_tint?: AvatarTint }) {
    setError(null);
    const { data, error: err } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", userId)
      .select()
      .single();
    if (err || !data) { setError("Failed to save. Try again."); return; }
    setProfile(data as Parameters<typeof setProfile>[0]);
  }

  return (
    <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 10, padding: 12 }}>
      {/* Preview at seat size */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 14 }}>
        <View style={{
          width: 54, height: 58, borderRadius: 12,
          backgroundColor: C.card, borderWidth: 1.5, borderColor: C.edge,
          alignItems: "center", justifyContent: "center",
        }}>
          <SkullAvatar skull={avatar.skull} size={46} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: MONO, color: C.fg, fontSize: 15, marginBottom: 2 }}>
            {profile?.avatar_skull ? "Your skull" : "Pick a skull"}
          </Text>
          <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 12 }}>
            Shown at your seat and next to your name.
          </Text>
        </View>
      </View>

      {/* Tints */}
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}>
        {AVATAR_TINT_IDS.map((t) => {
          const active = t === avatar.tint;
          return (
            <TouchableOpacity
              key={t}
              onPress={() => save({ avatar_tint: t })}
              accessibilityLabel={`${t} tint`}
              style={{
                width: 28, height: 28, borderRadius: 14,
                backgroundColor: avatarColor(t),
                borderWidth: 2, borderColor: active ? C.fg : C.border,
                opacity: active ? 1 : 0.8,
              }}
            />
          );
        })}
      </View>

      {/* Skull grid */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {SKULL_IDS.map((id) => {
          const active = id === avatar.skull;
          return (
            <TouchableOpacity
              key={id}
              onPress={() => save({ avatar_skull: id })}
              style={{
                width: cell, height: cell, borderRadius: 10,
                backgroundColor: active ? C.accentTint : C.surface2,
                borderWidth: 1.5, borderColor: active ? C.accent : C.border,
                alignItems: "center", justifyContent: "center",
              }}
            >
              <SkullAvatar skull={id} size={cell - 14} color={active ? color : C.fgMuted} />
            </TouchableOpacity>
          );
        })}
      </View>

      {error && (
        <Text style={{ fontFamily: MONO, fontSize: 11, color: C.danger, marginTop: 10 }}>{error}</Text>
      )}
    </View>
  );
}

// ── Settings tab ─────────────────────────────────────────────────
function SettingsTab() {
  const { user, profile, setProfile, emotesMuted, setEmotesMuted, palette, setPalette } = useStore();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function handleSave() {
    if (!user || !name.trim()) return;
    setSaving(true);
    setSaveError(null);
    const { data, error } = await supabase
      .from("profiles")
      .update({ display_name: name.trim() })
      .eq("id", user.id)
      .select()
      .single();
    setSaving(false);
    if (error) { setSaveError("Failed to save. Try again."); return; }
    if (data) setProfile(data as Parameters<typeof setProfile>[0]);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 28, paddingBottom: 56 }}>
      <Text style={{ fontFamily: MONO, fontSize: 11, letterSpacing: 4, color: C.accent, textTransform: "uppercase", marginBottom: 8 }}>
        Account
      </Text>
      <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.fg, letterSpacing: -0.5, marginBottom: 32 }}>
        Settings
      </Text>

      {/* Display name */}
      <View style={{ marginBottom: 32 }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 10 }}>
          Display name
        </Text>
        <TextInput
          style={{
            backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.border,
            borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16,
            color: C.fg, fontFamily: MONO, fontSize: 15, marginBottom: 10,
          }}
          placeholderTextColor={C.fgFaint}
          value={name}
          onChangeText={(t) => { setName(t); setSaved(false); setSaveError(null); }}
        />
        {saveError && (
          <Text style={{ fontFamily: MONO, fontSize: 11, color: C.danger, marginBottom: 8 }}>{saveError}</Text>
        )}
        <TouchableOpacity
          onPress={handleSave}
          disabled={saving || !name.trim()}
          style={{
            backgroundColor: saved ? C.successTint : C.surface,
            borderWidth: 1,
            borderColor: saved ? C.success : C.border,
            borderRadius: 10, paddingVertical: 12, alignItems: "center",
            opacity: saving ? 0.6 : 1,
          }}
        >
          {saving ? (
            <ActivityIndicator color={C.fgMuted} size="small" />
          ) : (
            <Text style={{ fontFamily: MONO, fontSize: 12, color: saved ? C.success : C.fgMuted }}>
              {saved ? "Saved" : "Save changes"}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Avatar */}
      <View style={{ marginBottom: 32 }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 10 }}>
          Avatar
        </Text>
        {user && <AvatarPicker userId={user.id} />}
      </View>

      {/* Email (read-only) */}
      <View style={{ marginBottom: 40 }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 10 }}>
          Email
        </Text>
        <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 15 }}>{user?.email ?? "—"}</Text>
        </View>
      </View>

      {/* Table preferences */}
      <View style={{ marginBottom: 40 }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 10 }}>
          Table
        </Text>
        <View
          style={{
            backgroundColor: C.surface, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 10,
            paddingVertical: 12, paddingHorizontal: 16,
            flexDirection: "row", alignItems: "center", justifyContent: "space-between",
          }}
        >
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={{ fontFamily: MONO, color: C.fg, fontSize: 15, marginBottom: 2 }}>Mute emotes</Text>
            <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 12 }}>
              Hide other players' taunts during games. Yours still send.
            </Text>
          </View>
          <Switch
            value={emotesMuted}
            onValueChange={setEmotesMuted}
            trackColor={{ false: C.switchTrack, true: C.accent }}
            thumbColor={C.switchThumb}
          />
        </View>
      </View>

      {/* Color profile — swaps the whole UI palette (theme.ts PALETTES) */}
      <View style={{ marginBottom: 40 }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 10 }}>
          Appearance
        </Text>
        <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: MONO, color: C.fg, fontSize: 15, marginBottom: 2 }}>
            Color profile: {PALETTE_NAMES[palette]}
          </Text>
          <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 12, marginBottom: 12 }}>
            Arcade is the dark table look. Classic is light paper and ink, like miadicegame.com.
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {PALETTE_IDS.map((id) => {
              const on = id === palette;
              return (
                <TouchableOpacity
                  key={id}
                  onPress={() => setPalette(id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{
                    flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: "center",
                    backgroundColor: on ? C.accent : "transparent",
                    borderWidth: 1, borderColor: on ? C.accent : C.border,
                  }}
                >
                  <Text style={{ fontFamily: DISPLAY, fontSize: 14, fontWeight: "600", color: on ? C.onAccent : C.fgMuted }}>
                    {PALETTE_NAMES[id]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* Sign out */}
      <View style={{ borderTopWidth: 1, borderTopColor: C.borderSoft, paddingTop: 28 }}>
        <TouchableOpacity
          onPress={() => supabase.auth.signOut()}
          style={{ borderWidth: 1, borderColor: C.danger, borderRadius: 10, paddingVertical: 13, alignItems: "center" }}
        >
          <Text style={{ fontFamily: MONO, fontSize: 12, color: C.danger }}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

// ── Screen ────────────────────────────────────────────────────────
export default function PlayScreen() {
  const { profile, user } = useStore();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;
  const maxW = Math.min(width, 560);

  // The active tab lives in the URL (?tab=shop) so a browser reload — or a
  // shared link — restores the tab instead of snapping back to Play.
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const tabParam = Array.isArray(tab) ? tab[0] : tab;
  const [activeTab, setActiveTab] = useState<Tab>(
    TABS.some((t) => t.id === tabParam) ? (tabParam as Tab) : "play",
  );

  function selectTab(t: Tab) {
    setActiveTab(t);
    setHomeError(null);
    // Keep the URL in sync; Play (the default) keeps a clean URL.
    router.setParams({ tab: t === "play" ? undefined : t });
  }

  const [loading,          setLoading]          = useState<"create" | "quick" | "superQuick" | "join" | null>(null);
  const [homeError,        setHomeError]        = useState<string | null>(null);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [modeModalVisible, setModeModalVisible] = useState(false);
  const [joinCode,         setJoinCode]         = useState("");
  const [joinError,        setJoinError]        = useState<string | null>(null);
  // `disabled` only lands after a re-render, so a fast double tap can still
  // fire twice (two rooms); this guard is synchronous
  const busyRef = useRef(false);

  async function handleCreateGame() {
    if (!user || busyRef.current) return;
    busyRef.current = true;
    setHomeError(null);
    setLoading("create");
    const { roomId, error } = await createRoom(user.id, "private");
    busyRef.current = false;
    setLoading(null);
    if (error || !roomId) { setHomeError(error ?? "Failed to create room"); return; }
    router.push(`/lobby/${roomId}` as never);
  }

  async function handleQuickMatch(type: "quickmatch" | "quickmatch_super") {
    if (!user || busyRef.current) return;
    busyRef.current = true;
    setHomeError(null);
    setLoading(type === "quickmatch" ? "quick" : "superQuick");
    const { roomId, error } = await findOrJoinQuickMatch(user.id, type);
    busyRef.current = false;
    setLoading(null);
    setModeModalVisible(false);
    if (error || !roomId) { setHomeError(error ?? "Failed to find match"); return; }
    router.push(`/lobby/${roomId}` as never);
  }

  async function handleJoinByCode() {
    if (!user || joinCode.length !== 6 || busyRef.current) return;
    busyRef.current = true;
    setJoinError(null);
    setLoading("join");
    const { roomId, spectate, error } = await joinByCode(joinCode, user.id);
    busyRef.current = false;
    setLoading(null);
    if (error || !roomId) { setJoinError(error ?? "Room not found"); return; }
    setJoinModalVisible(false);
    setJoinCode("");
    // A game that has already started: watch it
    router.push((spectate ? `/game/${roomId}` : `/lobby/${roomId}`) as never);
  }

  function closeJoinModal() {
    // Mid-join the room is being joined anyway; closing would just hide it
    if (busyRef.current) return;
    setJoinModalVisible(false);
    setJoinCode("");
    setJoinError(null);
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView style={{ flex: 1 }}>

        {/* ── Color-block strip ── */}
        <View style={{ flexDirection: "row", height: 4 }}>
          <View style={{ flex: 1, backgroundColor: C.accent }} />
          <View style={{ flex: 1, backgroundColor: C.secondary }} />
          <View style={{ flex: 1, backgroundColor: C.warn }} />
        </View>

        {/* ── Header ── */}
        <View style={{
          flexDirection: "row", alignItems: "center",
          paddingHorizontal: 24, paddingTop: 14, paddingBottom: 10,
          borderBottomWidth: 1, borderBottomColor: C.borderSoft,
        }}>
          <View style={{ backgroundColor: C.logoBadge, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 }}>
            <Image source={require("../../assets/mia-logo.png")} style={{ width: 52, height: 29, resizeMode: "contain" }} />
          </View>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, marginLeft: 16 }}>
            {user && (() => {
              const avatar = resolveAvatar(profile ?? { id: user.id });
              return (
                <TouchableOpacity
                  onPress={() => selectTab("settings")}
                  style={{
                    width: 30, height: 30, borderRadius: 15,
                    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
                    alignItems: "center", justifyContent: "center",
                  }}
                >
                  <SkullAvatar skull={avatar.skull} size={22} color={avatarColor(avatar.tint)} />
                </TouchableOpacity>
              );
            })()}
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.success }} />
            <Text style={{ fontFamily: MONO, fontSize: 13, color: C.fgMuted }}>
              {profile?.display_name ?? "player"}
            </Text>
          </View>
          <TouchableOpacity onPress={() => supabase.auth.signOut()}>
            <Text style={{ fontFamily: MONO, fontSize: 10, color: C.fgFaint, letterSpacing: 2, textTransform: "uppercase" }}>Sign out</Text>
          </TouchableOpacity>
        </View>

        {/* ── Tab bar ── */}
        <TabBar active={activeTab} onSelect={selectTab} />

        {/* ── Play tab ── */}
        {activeTab === "play" && (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
            <View style={{ width: "100%", maxWidth: maxW }}>

              {homeError && (
                <Text style={{ fontFamily: MONO, fontSize: 12, color: C.danger, marginBottom: 16 }}>{homeError}</Text>
              )}

              <TouchableOpacity
                onPress={handleCreateGame}
                disabled={!!loading}
                style={{
                  backgroundColor: C.primary, borderRadius: 14,
                  padding: isWide ? 28 : 22, marginBottom: 12,
                  opacity: loading ? 0.65 : 1,
                }}
              >
                {loading === "create" ? <ActivityIndicator color={C.onPrimary} /> : (
                  <>
                    <Text style={{ fontFamily: DISPLAY, fontSize: isWide ? 22 : 20, fontWeight: "700", color: C.onPrimary }}>Create Game</Text>
                    <Text style={{ fontFamily: MONO, fontSize: 14, color: C.onPrimaryMuted, marginTop: 6 }}>
                      Start a private room and share a code with friends. Unranked.
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => { setHomeError(null); setModeModalVisible(true); }}
                disabled={!!loading}
                style={{
                  backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.secondary,
                  borderRadius: 14, padding: isWide ? 22 : 18, opacity: loading ? 0.65 : 1,
                }}
              >
                <Text style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: "600", color: C.secondary, marginBottom: 6 }}>Quick Match</Text>
                <Text style={{ fontFamily: MONO, fontSize: 13, color: C.fgMuted, lineHeight: 19 }}>Random open table. Classic or Super Cups.</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => { setHomeError(null); setJoinModalVisible(true); }}
                disabled={!!loading}
                style={{
                  marginTop: 12, backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.secondary,
                  borderRadius: 14, padding: isWide ? 22 : 18, opacity: loading ? 0.65 : 1,
                }}
              >
                <Text style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: "600", color: C.secondary, marginBottom: 6 }}>Join with Code</Text>
                <Text style={{ fontFamily: MONO, fontSize: 13, color: C.fgMuted, lineHeight: 19 }}>Enter the 6-character room code — or a started game's code to watch it</Text>
              </TouchableOpacity>

              {user && <LiveGames userId={user.id} onOpenGame={(id) => router.push(`/game/${id}` as never)} />}

            </View>
          </View>
        )}

        {activeTab === "shop"        && <ShopTab />}
        {activeTab === "rules"       && <RulesTab />}
        {activeTab === "leaderboard" && <LeaderboardTab />}
        {activeTab === "settings"    && <SettingsTab />}

      </SafeAreaView>

      {/* ── Quick Match mode submenu ── */}
      <Modal
        visible={modeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!loading) setModeModalVisible(false); }}
      >
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, backgroundColor: C.scrim }}>
          <View style={{ width: "100%", maxWidth: 440, backgroundColor: C.surface, borderRadius: 20, padding: 28, borderWidth: 1, borderColor: C.border }}>
            <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.secondary, textTransform: "uppercase", marginBottom: 10 }}>
              Quick Match
            </Text>
            <Text style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: "700", color: C.fg, letterSpacing: -0.5, marginBottom: 6 }}>
              Pick a mode
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 14, color: C.fgMuted, marginBottom: 22 }}>
              Each mode has its own pool of open tables.
            </Text>

            {QUICK_MODES.map((m) => {
              const busy = loading === m.loading;
              return (
                <TouchableOpacity
                  key={m.type}
                  onPress={() => handleQuickMatch(m.type)}
                  disabled={!!loading}
                  style={{
                    backgroundColor: C.surface2, borderWidth: 1.5, borderColor: m.color,
                    borderRadius: 12, padding: 16, marginBottom: 10, opacity: loading && !busy ? 0.5 : 1,
                  }}
                >
                  {busy ? <ActivityIndicator color={m.color} /> : (
                    <>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                        <Text style={{ fontFamily: DISPLAY, fontSize: 16, fontWeight: "600", color: C.fg }}>{m.label}</Text>
                        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: m.color, textTransform: "uppercase" }}>
                          {m.ranked ? "Ranked" : "Unranked"}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgMuted, lineHeight: 16 }}>{m.blurb}</Text>
                    </>
                  )}
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              onPress={() => setModeModalVisible(false)}
              disabled={!!loading}
              style={{ marginTop: 6, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingVertical: 13, alignItems: "center" }}
            >
              <Text style={{ fontFamily: DISPLAY, color: C.fgMuted, fontWeight: "500", fontSize: 14 }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Join modal ── */}
      <Modal visible={joinModalVisible} transparent animationType="fade" onRequestClose={closeJoinModal}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, backgroundColor: C.scrim }}>
          <View style={{ width: "100%", maxWidth: 440, backgroundColor: C.surface, borderRadius: 20, padding: 28, borderWidth: 1, borderColor: C.border }}>
            <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.accent, textTransform: "uppercase", marginBottom: 10 }}>
              Join Game
            </Text>
            <Text style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: "700", color: C.fg, letterSpacing: -0.5, marginBottom: 6 }}>
              Enter table code
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 14, color: C.fgMuted, marginBottom: 22 }}>
              The 6-character code from your host.
            </Text>

            <TextInput
              style={{
                backgroundColor: C.bg, borderWidth: 2,
                borderColor: joinCode.length === 6 ? C.accent : C.border,
                borderRadius: 12, paddingVertical: 14, color: C.fg,
                fontSize: 30, fontFamily: DISPLAY, fontWeight: "700",
                textAlign: "center", letterSpacing: 10,
                marginBottom: joinError ? 8 : 16,
              }}
              placeholder="······"
              placeholderTextColor={C.fgFaint}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              value={joinCode}
              onChangeText={(t) => { setJoinCode(t.toUpperCase()); setJoinError(null); }}
            />

            {joinError && (
              <Text style={{ fontFamily: MONO, fontSize: 11, color: C.danger, textAlign: "center", marginBottom: 12 }}>
                {joinError}
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                onPress={closeJoinModal}
                disabled={loading === "join"}
                style={{ flex: 1, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingVertical: 13, alignItems: "center" }}
              >
                <Text style={{ fontFamily: DISPLAY, color: C.fgMuted, fontWeight: "500", fontSize: 14 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleJoinByCode}
                disabled={joinCode.length !== 6 || loading === "join"}
                style={{ flex: 1, backgroundColor: joinCode.length === 6 ? C.primary : C.surface2, borderRadius: 10, paddingVertical: 13, alignItems: "center", opacity: joinCode.length !== 6 ? 0.5 : 1 }}
              >
                {loading === "join" ? <ActivityIndicator color={C.onPrimary} /> : (
                  <Text style={{ fontFamily: DISPLAY, color: joinCode.length === 6 ? C.onPrimary : C.fgFaint, fontWeight: "600", fontSize: 14 }}>Join</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
