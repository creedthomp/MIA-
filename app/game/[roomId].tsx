import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  Platform,
  BackHandler,
  AppState,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/services/supabase";
import { invokeFunction } from "@/services/functions";
import { useStore } from "@/services/store";
import { roundPlayerOrder } from "@/services/store/gameSlice";
import { subscribeToGame, unsubscribeFromGame, broadcastGameEvent } from "@/services/gameChannel";
import { playEmoteVoice, unloadSounds } from "@/services/sounds";
import { voiceForUser } from "@/utils/voice";
import { resolveAvatar } from "@/utils/avatar";
import { isQuickMatch, isRanked } from "@/utils/roomType";
import { DEFAULT_TABLE_LOOK, resolveTableLook, type TableLook } from "@/utils/tableLook";
import { formatDeclaration, isValidDeclaration } from "@/utils/declarations";
import { rollToDeclaration } from "@/utils/dice";
import { getRank } from "@/utils/rollHierarchy";
import { GameTable2 } from "@/components/game2/GameTable2";
import { RoomBackdrop } from "@/components/game2/RoomBackdrop";
import { TableTagline } from "@/components/game2/TableTagline";
import { sideColumnWidth } from "@/components/game2/tableGeometry";
import { VerdictSheet } from "@/components/game2/VerdictSheet";
import type { TablePlayer } from "@/components/game2/PlayerPlaque";
import { DeclarationInput } from "@/components/game/DeclarationInput";
import { EmotePicker } from "@/components/game/EmotePicker";
import { RollHistory, isHistoryEvent, type HistoryEntry } from "@/components/game/RollHistory";
import { SuperCupTray, type SuperCupState } from "@/components/game/SuperCupTray";
import { fetchIsMia } from "@/services/leaderboard";
import { fetchEntitlements } from "@/services/purchases";
import { ownedSuperCups, SUPER_CUPS, type SuperCupId } from "@/utils/superCups";
import { sendRequest } from "@/services/friends";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { isTurnOverdue, turnSecondsLeft } from "@/utils/turnClock";
import type { Player, Declaration, Roll } from "@/types/game";
import type { ChallengeResolvedPayload, EmoteId } from "@/types/realtimeEvents";

import { COLORS, CUP_COLORS, FONT } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

// How long the table reveal plays before the verdict card appears
const VERDICT_DELAY_MS = 2600;
// Verdict card auto-dismisses after this (Continue still skips it early)
const VERDICT_AUTO_MS = 3000;
// How long an emote bubble stays on screen (bubble self-fades just before this)
const EMOTE_VISIBLE_MS = 2450;
// How long the "X played a Super Cup" line stays up
const CUP_NOTICE_MS = 2600;
// How long the "X left the table" / "X ran out of time" banner stays up
const TABLE_NOTICE_MS = 3500;
// Under this many seconds the turn clock turns red
const CLOCK_WARN_SECONDS = 10;
// Stuck between rounds or on a challenge this long (past the reveal) → re-read
// the turn from the server: the player who should broadcast it may have dropped
const ROUND_STALL_MS = 5000;
const CHALLENGE_STALL_MS = 8000;
// A timeout report that never reached the server is tried again after this
const TIMEOUT_RETRY_MS = 3000;
// Broadcasts are fire-and-forget, so one lost on a flaky connection leaves the
// table showing a turn the server has moved past. The server's turn is checked
// on this beat; a mismatch that outlasts WATCHDOG_STRIKES beats (so it isn't a
// broadcast still in flight) means we missed something, and we resync.
const WATCHDOG_MS = 4000;
const WATCHDOG_STRIKES = 2;
// Loading the table retries reads that fail (flaky network) on this backoff
const LOAD_RETRY_MAX_MS = 8000;

// Edge function response shape (superset of the broadcast payload)
interface ChallengeResult {
  wasHonest: boolean;
  loserUserId: string;
  livesLost: number;
  shielded: boolean;
  newLives: number;
  isEliminated: boolean;
  revealedRoll: Roll;
  declared: Declaration;
  winnerUserId: string | null;
  nextStarterUserId: string | null;
}

// handle-disconnect / turn-timeout response shapes
interface ExitResult {
  winnerUserId: string | null;
  nextStarterUserId: string | null;
}

interface ConcedeResult extends ExitResult {
  roll: Roll;
  declared: Declaration;
  newLives: number;
  isEliminated: boolean;
}

interface TimeoutResult extends ExitResult {
  timedOutUserId: string;
  newLives: number;
  isEliminated: boolean;
}

export default function GameScreen() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const router = useRouter();
  const {
    user,
    gamePlayers,
    currentTurnUserId,
    previousTurnUserId,
    currentDeclaration,
    myActualRoll,
    phase,
    winnerId,
    lastEvent,
    initGame,
    applyBroadcastEvent,
    setMyRoll,
    syncFromServer,
    setPassing,
    resetGame,
  } = useStore();

  const { width } = useWindowDimensions();
  const [loading, setLoading] = useState(true);
  const [isRolling, setIsRolling] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [revealData, setRevealData] = useState<ChallengeResolvedPayload | null>(null);
  const [showVerdict, setShowVerdict] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [flashUserId, setFlashUserId] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [challengerName, setChallengerName] = useState<string | null>(null);
  const [roundKey, setRoundKey] = useState(0); // bumped each round to reset DeclarationInput
  const [activeEmotes, setActiveEmotes] = useState<Record<string, { emote: EmoteId; key: number }>>({});
  const [isMia, setIsMia] = useState(false); // current global #1 gets the crown emote
  const [friendAdded, setFriendAdded] = useState<Set<string>>(new Set());
  const [tableLook, setTableLookState] = useState<TableLook>(DEFAULT_TABLE_LOOK);
  // Super Cups — only populated when the room has the mode on
  const [myCups, setMyCups] = useState<SuperCupId[]>([]);
  // Each owned cup plays once per game (Black stays armed until it saves you)
  const [cupStates, setCupStates] = useState<Partial<Record<SuperCupId, SuperCupState>>>({});
  const [cupBusy, setCupBusy] = useState<SuperCupId | null>(null);
  const [reverseOn, setReverseOn] = useState(false);          // Purple, applies at declare
  const [passTarget, setPassTarget] = useState<string | null>(null); // Blue
  const [xrayRoll, setXrayRoll] = useState<Roll | null>(null); // Red, seen only by me
  const [cupNotice, setCupNotice] = useState<string | null>(null);
  const [tableNotice, setTableNotice] = useState<string | null>(null);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Rolled under the call: own up and take a strike instead of bluffing
  const [concedeConfirm, setConcedeConfirm] = useState(false);
  const [conceding, setConceding] = useState(false);
  // This game's calls, pulls and strikes (RollHistory), from the broadcasts seen here
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const historyIdRef = useRef(0);
  // Turn clock — local start of the current turn (ms), null while no one is on it
  const [turnStartedAt, setTurnStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // One Roll / Pull It / Declare request at a time (double taps)
  const actionBusyRef = useRef(false);
  const isRankedRef = useRef(false);
  const isQuickMatchRef = useRef(false);
  const finalizedRef = useRef(false);
  const verdictTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const verdictAutoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const verdictHandledRef = useRef(false);
  // Mirror of revealData — the auto-dismiss timer fires from a stale closure
  const revealDataRef = useRef<ChallengeResolvedPayload | null>(null);
  const emoteTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const emoteKeyRef = useRef(0);
  const cupNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tableNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Turn clock: the turn already reported as overdue, and a pending retry
  const timeoutReportedRef = useRef<number | null>(null);
  const timeoutRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Starts "offline" so the first SUBSCRIBED also reads the server: a
  // broadcast sent before the channel was up is otherwise lost
  const wasOfflineRef = useRef(true);
  // False once we've left the game — late async reads mustn't write to the store
  const liveRef = useRef(true);
  // Who opens the next round — from resolve-challenge, used by the challenger
  const nextStarterRef = useRef<string | null>(null);
  // The last player who walked out (their elimination needs no second notice)
  const leftUserIdRef = useRef<string | null>(null);
  // "You're out" card — the eliminated player can put it away and just watch
  const [outCardDismissed, setOutCardDismissed] = useState(false);

  const myPlayer = gamePlayers.find((p) => p.userId === user?.id);
  const currentPlayer = gamePlayers.find((p) => p.userId === currentTurnUserId);
  const winner = gamePlayers.find((p) => p.userId === winnerId);
  const isMyTurn = currentTurnUserId === user?.id;
  const amIActive = myPlayer?.isActive ?? false;
  // Seated: dealt into this game (still in, or knocked out). Otherwise a spectator.
  const isSeated = myPlayer != null;
  const canPullIt = isMyTurn && currentDeclaration != null && previousTurnUserId != null;
  // Blue Cup: declaring without having rolled
  const isPassing = phase === "my_turn_declare" && myActualRoll == null;
  // Your dice can't meet the call — you may own up instead of bluffing
  const rolledUnder = phase === "my_turn_declare" && myActualRoll != null && currentDeclaration != null
    && getRank(rollToDeclaration(myActualRoll)) < getRank(currentDeclaration);

  const tablePlayers: TablePlayer[] = [...gamePlayers]
    .sort((a, b) => a.turnOrder - b.turnOrder)
    .map((p) => ({
      id: p.userId,
      name: p.displayName,
      lives: p.lives,
      isActive: p.isActive,
      characterId: p.avatar.skull,
      tint: p.avatar.tint,
    }));

  // Initial setup
  useEffect(() => {
    if (!roomId || !user) return;
    const userId = user.id;
    let cancelled = false;
    liveRef.current = true;

    // A failed read on a flaky connection is retried, never treated as "no
    // such game" — only a room that really isn't there sends you back
    async function loadTable(): Promise<"ok" | "gone" | "retry"> {
      const { data: room, error: roomError } = await supabase
        .from("rooms")
        .select("type, table_style, cup_color, super_cups")
        .eq("id", roomId)
        .single();

      if (roomError?.code === "PGRST116") return "gone"; // no such room
      if (!room) return "retry";

      const { data: rp, error: rpError } = await supabase
        .from("room_players")
        .select("user_id, lives, turn_order, is_active")
        .eq("room_id", roomId);

      if (rpError || !rp) return "retry";
      if (!rp.length) return "gone";

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_skull, avatar_tint")
        .in("id", rp.map((p) => p.user_id));

      if (profilesError) return "retry";
      if (cancelled) return "ok";

      setTableLookState(resolveTableLook(room));
      isRankedRef.current = isRanked(room.type);
      isQuickMatchRef.current = isQuickMatch(room.type);

      const players: Player[] = rp.map((p) => {
        const profile = profiles?.find((pr) => pr.id === p.user_id);
        return {
          userId: p.user_id,
          displayName: profile?.display_name ?? "Unknown",
          lives: p.lives,
          turnOrder: p.turn_order,
          isActive: p.is_active,
          avatar: resolveAvatar(profile ?? { id: p.user_id }),
        };
      });

      initGame(players, userId);
      setLoading(false);
      fetchIsMia(userId).then(setIsMia);
      if (room.super_cups) fetchEntitlements().then((e) => setMyCups(ownedSuperCups(e)));

      subscribeToGame(
        roomId,
        (event) => {
          applyBroadcastEvent(event, userId);
          if (isHistoryEvent(event)) {
            historyIdRef.current += 1;
            const entry = { id: historyIdRef.current, event };
            setHistory((h) => [...h, entry]);
          }
        },
        (isConnected) => {
          setConnected(isConnected);
          // Broadcasts sent while we were offline are gone — catch up
          if (isConnected && wasOfflineRef.current) resyncFromServer();
          wasOfflineRef.current = !isConnected;
        },
      );

      // The server deals the seats and picks the opener when the room goes
      // active (20240019), so a fresh game and a rejoin both load from it
      await resyncFromServer();
      return "ok";
    }

    async function setup() {
      for (let attempt = 0; !cancelled; attempt++) {
        const result = await loadTable();
        if (result === "ok") return;
        if (result === "gone") { if (!cancelled) goBack(); return; }
        await new Promise((r) => setTimeout(r, Math.min(LOAD_RETRY_MAX_MS, 1000 * 2 ** attempt)));
      }
    }

    setup();

    return () => {
      cancelled = true;
      liveRef.current = false;
      if (verdictTimerRef.current) clearTimeout(verdictTimerRef.current);
      if (verdictAutoRef.current) clearTimeout(verdictAutoRef.current);
      for (const t of Object.values(emoteTimersRef.current)) clearTimeout(t);
      if (cupNoticeTimerRef.current) clearTimeout(cupNoticeTimerRef.current);
      if (tableNoticeTimerRef.current) clearTimeout(tableNoticeTimerRef.current);
      if (timeoutRetryRef.current) clearTimeout(timeoutRetryRef.current);
      unloadSounds();
      unsubscribeFromGame();
      resetGame();
    };
  }, [roomId, user?.id]);

  // React to broadcast events that drive per-round presentation
  useEffect(() => {
    if (!lastEvent) return;

    switch (lastEvent.type) {
      case "ROUND_STARTED": {
        resetRoundPresentation();
        startTurnClock();
        break;
      }

      case "ROLL_DECLARED": {
        setXrayRoll(null);
        startTurnClock();
        break;
      }

      case "PLAYER_LEFT":
      case "TURN_TIMED_OUT": {
        const { userId } = lastEvent.payload;
        const isMe = userId === user?.id;
        const name = gamePlayers.find((p) => p.userId === userId)?.displayName ?? "Someone";
        if (lastEvent.type === "PLAYER_LEFT") leftUserIdRef.current = userId;
        showTableNotice(
          lastEvent.type === "PLAYER_LEFT"
            ? `${name} left the table`
            : isMe ? "You ran out of time — strike" : `${name} ran out of time — strike`,
        );
        break;
      }

      case "ROLL_CONCEDED": {
        const { userId, roll, declared } = lastEvent.payload;
        const what = `${formatDeclaration(rollToDeclaration(roll))}, under ${formatDeclaration(declared)}`;
        const name = gamePlayers.find((p) => p.userId === userId)?.displayName ?? "Someone";
        showTableNotice(userId === user?.id ? `You rolled ${what} — strike` : `${name} rolled ${what} — strike`);
        break;
      }

      case "SUPER_CUP": {
        const { userId, cupId } = lastEvent.payload;
        const who = userId === user?.id
          ? "You"
          : gamePlayers.find((p) => p.userId === userId)?.displayName ?? "Someone";
        setCupNotice(`${who} played ${SUPER_CUPS[cupId].name} — ${SUPER_CUPS[cupId].title}`);
        if (cupNoticeTimerRef.current) clearTimeout(cupNoticeTimerRef.current);
        cupNoticeTimerRef.current = setTimeout(() => setCupNotice(null), CUP_NOTICE_MS);
        break;
      }

      case "CHALLENGE": {
        const c = gamePlayers.find((p) => p.userId === lastEvent.payload.challengerUserId);
        setChallengerName(c?.displayName ?? null);
        break;
      }

      case "CHALLENGE_CANCELLED": {
        setChallengerName(null);
        break;
      }

      // Everyone (challenger included — broadcasts echo to self) watches the same
      // reveal: cup lifts aside, dice sit on the felt, then the verdict card drops.
      case "CHALLENGE_RESOLVED": {
        if (lastEvent.payload.shielded && lastEvent.payload.loserUserId === user?.id) {
          setCupStates((s) => ({ ...s, black: "used" }));
        }
        setXrayRoll(null);
        if (timeoutRetryRef.current) clearTimeout(timeoutRetryRef.current);
        setTurnStartedAt(null);
        setRevealData(lastEvent.payload);
        revealDataRef.current = lastEvent.payload;
        setChallengerName(null);
        verdictHandledRef.current = false;
        if (verdictTimerRef.current) clearTimeout(verdictTimerRef.current);
        if (verdictAutoRef.current) clearTimeout(verdictAutoRef.current);
        verdictTimerRef.current = setTimeout(() => setShowVerdict(true), VERDICT_DELAY_MS);
        verdictAutoRef.current = setTimeout(
          () => dismissVerdict(),
          VERDICT_DELAY_MS + VERDICT_AUTO_MS,
        );
        break;
      }

      case "LIFE_LOST": {
        const { userId, isEliminated } = lastEvent.payload;
        setFlashUserId(userId);
        setTimeout(() => setFlashUserId(null), 800);
        // A walk-out already got its "left the table" notice
        if (isEliminated && leftUserIdRef.current !== userId) {
          const name = gamePlayers.find((p) => p.userId === userId)?.displayName ?? "Someone";
          showTableNotice(userId === user?.id ? "You're out of the game" : `${name} is out of the game`);
        }
        break;
      }

      case "GAME_OVER": {
        setTurnStartedAt(null);
        // Score the ranked match. Every client fires this; the edge function
        // atomically claims the room so it runs exactly once.
        if (isRankedRef.current && !finalizedRef.current) {
          finalizedRef.current = true;
          invokeFunction("finalize-ranked-match", { roomId });
        }
        break;
      }

      case "EMOTE": {
        const { userId, emote } = lastEvent.payload;
        // Muting hides other players' emotes; your own always show
        const muted = useStore.getState().emotesMuted;
        if (muted && userId !== user?.id) break;
        // Voice line in that player's voice — silenced by the mute setting
        if (!muted) playEmoteVoice(emote, voiceForUser(userId));
        emoteKeyRef.current += 1;
        const key = emoteKeyRef.current;
        setActiveEmotes((prev) => ({ ...prev, [userId]: { emote, key } }));
        if (emoteTimersRef.current[userId]) clearTimeout(emoteTimersRef.current[userId]);
        emoteTimersRef.current[userId] = setTimeout(() => {
          delete emoteTimersRef.current[userId];
          setActiveEmotes((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
        }, EMOTE_VISIBLE_MS);
        break;
      }
    }
  }, [lastEvent]);

  // The cup goes down whenever it changes hands — a peek never carries over
  useEffect(() => { setPeeking(false); setConcedeConfirm(false); }, [currentTurnUserId]);

  // Turn clock — ticks while someone is on it; past zero, every client at the
  // table reports the turn (the player on the clock may have walked off).
  // The server checks its own clock, and only the first report lands.
  const clockLive =
    turnStartedAt != null &&
    !revealData &&
    (phase === "my_turn_pre_roll" || phase === "my_turn_declare" || phase === "others_turn");

  useEffect(() => {
    if (!clockLive) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [clockLive]);

  useEffect(() => {
    // Spectators watch the clock; only players at the table report it
    if (!clockLive || turnStartedAt == null || !isSeated) return;
    if (timeoutReportedRef.current === turnStartedAt || !isTurnOverdue(turnStartedAt, now)) return;
    timeoutReportedRef.current = turnStartedAt;
    reportTimeout();
  }, [clockLive, turnStartedAt, now]);

  const secondsLeft = clockLive && turnStartedAt != null ? turnSecondsLeft(turnStartedAt, now) : null;

  // Nobody opened the next round, or a challenge never resolved (the player
  // who drives it dropped mid-sequence) — fall back to the server's turn state
  useEffect(() => {
    if (phase !== "waiting" && phase !== "challenge_pending") return;
    const ms = phase === "challenge_pending"
      ? CHALLENGE_STALL_MS
      : (revealData ? VERDICT_DELAY_MS + VERDICT_AUTO_MS : 0) + ROUND_STALL_MS;
    const id = setTimeout(() => { resyncFromServer(); }, ms);
    return () => clearTimeout(id);
  }, [phase, revealData]);

  // Mid-turn watchdog (see WATCHDOG_MS). Between rounds and during a
  // challenge the stall timers above cover it, and the server legitimately
  // runs ahead of the reveal, so those phases are skipped.
  useEffect(() => {
    if (loading || !roomId) return;
    let strikes = 0;
    let stopped = false;
    const id = setInterval(async () => {
      const before = useStore.getState();
      const midTurn = before.phase === "my_turn_pre_roll" || before.phase === "my_turn_declare" || before.phase === "others_turn";
      if (!midTurn || revealDataRef.current) { strikes = 0; return; }
      const { data: room } = await supabase
        .from("rooms")
        .select("status, current_turn_user_id, current_declaration")
        .eq("id", roomId)
        .single();
      if (stopped || !room) return;
      const local = useStore.getState();
      const behind =
        room.status !== "active" ||
        room.current_turn_user_id !== local.currentTurnUserId ||
        room.current_declaration !== local.currentDeclaration;
      strikes = behind ? strikes + 1 : 0;
      if (strikes >= WATCHDOG_STRIKES) {
        strikes = 0;
        resyncFromServer();
      }
    }, WATCHDOG_MS);
    return () => { stopped = true; clearInterval(id); };
  }, [loading, roomId]);

  // Back from a locked phone or another app/tab: the game may have moved on
  useEffect(() => {
    if (loading) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") resyncFromServer();
    });
    return () => sub.remove();
  }, [loading]);

  // Android hardware back gets the same leave prompt as the back arrow
  useEffect(() => {
    if (!amIActive || phase === "game_over") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setLeaveConfirm(true);
      return true;
    });
    return () => sub.remove();
  }, [amIActive, phase]);

  function resetRoundPresentation() {
    if (verdictTimerRef.current) clearTimeout(verdictTimerRef.current);
    if (verdictAutoRef.current) clearTimeout(verdictAutoRef.current);
    setPeeking(false);
    setActionError(null);
    setRevealData(null);
    revealDataRef.current = null;
    setShowVerdict(false);
    setChallengerName(null);
    setRoundKey((k) => k + 1);
    setXrayRoll(null);
    setReverseOn(false);
    setPassTarget(null);
  }

  // Rebuild the table from the server (rooms + room_players): on rejoin, and
  // when the broadcast that should have moved the game on never arrived
  async function resyncFromServer() {
    if (!roomId || !user) return;
    const [{ data: room }, { data: rp }] = await Promise.all([
      supabase
        .from("rooms")
        .select("status, current_turn_user_id, previous_turn_user_id, current_declaration, turn_started_at")
        .eq("id", roomId)
        .single(),
      supabase
        .from("room_players")
        .select("user_id, lives, is_active, turn_order")
        .eq("room_id", roomId),
    ]);
    if (!liveRef.current || !room || !rp) return;

    const players = rp.map((p) => ({ userId: p.user_id, lives: p.lives, isActive: p.is_active }));
    const active = rp.filter((p) => p.is_active).sort((a, b) => a.turn_order - b.turn_order);

    if (room.status !== "active") {
      syncFromServer({ players, turn: null }, user.id);
      // A spectator can't read a finished game's seats: the winner may be
      // unknown to them ("Someone wins"), but the game still ends on screen
      const winnerUserId = active.length === 1 ? active[0].user_id : rp.length === 0 ? "" : null;
      if (room.status === "finished" && winnerUserId != null && useStore.getState().phase !== "game_over") {
        applyBroadcastEvent({ type: "GAME_OVER", payload: { winnerUserId } }, user.id);
      }
      return;
    }

    // Before the first call the opener is the lowest active seat (as on the server)
    const currentTurnUserId = room.current_turn_user_id ?? active[0]?.user_id;
    if (!currentTurnUserId) return;

    syncFromServer({
      players,
      turn: {
        currentTurnUserId,
        previousTurnUserId: room.previous_turn_user_id,
        currentDeclaration: room.current_declaration,
      },
    }, user.id);
    if (revealDataRef.current) resetRoundPresentation();
    // A report still pending for this turn must be allowed to go again
    if (timeoutRetryRef.current) clearTimeout(timeoutRetryRef.current);
    timeoutRetryRef.current = null;
    timeoutReportedRef.current = null;
    const startedAt = room.turn_started_at ? Date.parse(room.turn_started_at) : Date.now();
    setTurnStartedAt(Math.min(startedAt, Date.now()));
  }

  function startTurnClock() {
    if (timeoutRetryRef.current) clearTimeout(timeoutRetryRef.current);
    timeoutRetryRef.current = null;
    setTurnStartedAt(Date.now());
  }

  function showTableNotice(text: string) {
    setTableNotice(text);
    if (tableNoticeTimerRef.current) clearTimeout(tableNoticeTimerRef.current);
    tableNoticeTimerRef.current = setTimeout(() => setTableNotice(null), TABLE_NOTICE_MS);
  }

  async function reportTimeout() {
    if (!roomId) return;
    const { data, error } = await invokeFunction("turn-timeout", { roomId });
    if (error) {
      // Didn't reach the server — let the overdue check report it again
      timeoutRetryRef.current = setTimeout(() => { timeoutReportedRef.current = null; }, TIMEOUT_RETRY_MS);
      return;
    }
    if (!data || data.error || data.alreadyHandled) {
      // Someone else handled it (or the game moved on). If their broadcasts
      // never show up (a new turn clears this timer), read the server's state.
      timeoutRetryRef.current = setTimeout(() => { resyncFromServer(); }, ROUND_STALL_MS);
      return;
    }

    // Our clock ran ahead of the server's — try again when it's due
    if (data.retryInMs != null) {
      timeoutRetryRef.current = setTimeout(reportTimeout, (data.retryInMs as number) + 250);
      return;
    }

    const { timedOutUserId, newLives, isEliminated, winnerUserId, nextStarterUserId } = data as unknown as TimeoutResult;
    await broadcastGameEvent({ type: "TURN_TIMED_OUT", payload: { userId: timedOutUserId } });
    await broadcastGameEvent({
      type: "LIFE_LOST",
      payload: { userId: timedOutUserId, newLives, isEliminated },
    });
    await finishRoundAfterExit(winnerUserId, nextStarterUserId);
  }

  // Rolled under the call and owning up: show the dice, take a strike, and
  // the next seat opens a fresh round (concede-roll)
  async function concedeRoll() {
    if (!roomId || !user || actionBusyRef.current) return;
    actionBusyRef.current = true;
    setConceding(true);
    setActionError(null);
    const { data, error } = await invokeFunction("concede-roll", { roomId });
    setConceding(false);
    setConcedeConfirm(false);
    if (error || !data || data.error) {
      actionBusyRef.current = false;
      setActionError(data?.error ?? "Couldn't do that. Try again.");
      return;
    }

    const { roll, declared, newLives, isEliminated, winnerUserId, nextStarterUserId } = data as unknown as ConcedeResult;
    await broadcastGameEvent({ type: "ROLL_CONCEDED", payload: { userId: user.id, roll, declared } });
    await broadcastGameEvent({ type: "LIFE_LOST", payload: { userId: user.id, newLives, isEliminated } });
    await finishRoundAfterExit(winnerUserId, nextStarterUserId);
    actionBusyRef.current = false;
    setPeeking(false);
  }

  // Walking out of the table puts you out of the game (handle-disconnect).
  // A dropped connection doesn't: that seat just runs out its turn clocks.
  async function reportLeft(leftUserId: string) {
    if (!roomId) return;
    const { data, error } = await invokeFunction("handle-disconnect", {
      roomId, disconnectedUserId: leftUserId,
    });
    if (error || !data || data.error || data.alreadyInactive) return;

    await broadcastGameEvent({ type: "PLAYER_LEFT", payload: { userId: leftUserId } });
    await broadcastGameEvent({
      type: "LIFE_LOST",
      payload: { userId: leftUserId, newLives: 0, isEliminated: true },
    });
    const { winnerUserId, nextStarterUserId } = data as unknown as ExitResult;
    await finishRoundAfterExit(winnerUserId, nextStarterUserId);
  }

  // After a timeout or a leave: end the game, or open the next round
  async function finishRoundAfterExit(winnerUserId: string | null, nextStarterUserId: string | null) {
    if (winnerUserId) {
      await broadcastGameEvent({ type: "GAME_OVER", payload: { winnerUserId } });
    } else if (nextStarterUserId) {
      await startNextRound(nextStarterUserId);
    }
  }

  function handleBack() {
    if (amIActive && phase !== "game_over") setLeaveConfirm(true);
    else goBack();
  }
  // After a web refresh there's no history to go back to
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/play" as never);
  }

  async function leaveGame() {
    if (!user) return;
    setLeaving(true);
    await reportLeft(user.id);
    setLeaving(false);
    setLeaveConfirm(false);
    goBack();
  }

  // ---------- Actions ----------

  async function sendEmote(emote: EmoteId) {
    if (!user) return;
    await broadcastGameEvent({ type: "EMOTE", payload: { userId: user.id, emote } });
  }

  async function rollDice(): Promise<Roll | null> {
    const { data, error } = await invokeFunction("roll-dice", { roomId });
    if (error || !data || data.error) {
      setActionError(data?.error ?? "Roll failed. Try again.");
      return null;
    }
    return data.roll as Roll;
  }

  // Gold / Green replace the roll itself
  async function handleRoll(cupId?: "gold" | "green") {
    if (!roomId || actionBusyRef.current) return;
    actionBusyRef.current = true;
    setIsRolling(true);
    setPeeking(false);
    setActionError(null);
    setXrayRoll(null);

    const [roll] = await Promise.all([
      cupId ? invokeSuperCup(cupId).then((r) => r?.roll ?? null) : rollDice(),
      new Promise<void>((r) => setTimeout(r, 2000)),
    ]);

    setIsRolling(false);
    if (!roll) { actionBusyRef.current = false; return; }

    // Brief settle pause, then the cup tips up to show you your dice (tap the
    // cup or dice to cover them again)
    await new Promise<void>((r) => setTimeout(r, 200));
    actionBusyRef.current = false;
    setMyRoll(roll);
    if (useStore.getState().phase === "my_turn_declare") setPeeking(true);
  }

  // Spends a Super Cup server-side. null = refused (error shown).
  async function invokeSuperCup(cupId: SuperCupId): Promise<{ roll: Roll | null } | null> {
    if (!roomId || !user) return null;
    setCupBusy(cupId);
    setActionError(null);
    const { data, error } = await invokeFunction("use-super-cup", { roomId, cupId });
    setCupBusy(null);

    if (error || !data || data.error) {
      setActionError(data?.error ?? "Couldn't play that cup. Try again.");
      noteCupAlreadyPlayed(cupId, data?.error);
      return null;
    }

    await markCupPlayed(cupId);
    return { roll: (data.roll as Roll | null) ?? null };
  }

  // The tray forgets spent cups on reload; the server remembers. When it
  // says so, dim that cup so the player isn't offered it again.
  function noteCupAlreadyPlayed(cupId: SuperCupId, serverError: string | undefined) {
    if (serverError?.includes("already played your")) {
      setCupStates((s) => ({ ...s, [cupId]: "used" }));
    }
  }

  async function markCupPlayed(cupId: SuperCupId) {
    if (!user) return;
    setCupStates((s) => ({ ...s, [cupId]: cupId === "black" ? "armed" : "used" }));
    // The Black Cup shield stays secret until it saves you
    if (cupId !== "black") {
      await broadcastGameEvent({ type: "SUPER_CUP", payload: { userId: user.id, cupId } });
    }
  }

  async function handleSuperCup(cupId: SuperCupId) {
    switch (cupId) {
      case "gold":
      case "green":
        await handleRoll(cupId);
        break;
      case "blue":
        // Spent on declare, once the target and call are picked
        setPassTarget(null);
        setPassing(true);
        break;
      case "orange": {
        const result = await invokeSuperCup("orange");
        if (result?.roll) setXrayRoll(result.roll);
        break;
      }
      case "purple":
        setReverseOn((on) => !on);
        break;
      case "black":
        await invokeSuperCup("black");
        break;
    }
  }

  // Super Cups are played on your own turn, each once per game
  function canPlayCup(cupId: SuperCupId): boolean {
    if (cupStates[cupId] || !isMyTurn) return false;
    switch (cupId) {
      case "gold":
      case "green":
        return phase === "my_turn_pre_roll";
      case "blue":
      case "orange":
        return phase === "my_turn_pre_roll" && canPullIt && !xrayRoll;
      case "purple":
        return phase === "my_turn_declare" && !isPassing;
      case "black":
        return phase === "my_turn_pre_roll" || phase === "my_turn_declare";
    }
  }

  async function handleDeclare(declaration: Declaration) {
    if (!user || !roomId) return;
    setActionError(null);

    // Every claim must meet or beat the last one (DeclarationInput already blocks this)
    if (!isValidDeclaration(declaration, currentDeclaration)) return;

    if (isPassing && !passTarget) return;
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;

    // Blue / Purple are played as part of the call
    const cupId: SuperCupId | undefined = isPassing ? "blue" : reverseOn ? "purple" : undefined;
    if (cupId) setCupBusy(cupId);
    const { data, error } = await invokeFunction("declare-roll", {
      roomId, declaration, cupId, nextUserId: isPassing ? passTarget : undefined,
    });
    setCupBusy(null);

    if (error || !data || data.error) {
      actionBusyRef.current = false;
      setActionError(data?.error ?? "Call failed. Try again.");
      if (cupId) noteCupAlreadyPlayed(cupId, data?.error);
      return;
    }

    if (cupId) await markCupPlayed(cupId);

    // The server decided who's next — everyone follows that
    await broadcastGameEvent({
      type: "ROLL_DECLARED",
      payload: { userId: user.id, declaration, nextUserId: data.nextUserId as string },
    });

    actionBusyRef.current = false;
    setPeeking(false);
    setReverseOn(false);
    setPassTarget(null);
  }

  async function handlePullIt() {
    if (!roomId || !currentDeclaration || !previousTurnUserId || !user) return;
    if (actionBusyRef.current) return;
    actionBusyRef.current = true;

    setActionError(null);

    await broadcastGameEvent({
      type: "CHALLENGE",
      payload: { challengerUserId: user.id },
    });

    // The server reads the call and caller from its own turn state
    const { data, error } = await invokeFunction("resolve-challenge", { roomId });

    actionBusyRef.current = false;

    if (error || !data || data.error) {
      setActionError(data?.error ?? "Challenge failed. Try again.");
      // Unblock everyone from challenge_pending
      await broadcastGameEvent({ type: "CHALLENGE_CANCELLED", payload: {} });
      return;
    }

    const result = data as unknown as ChallengeResult;
    nextStarterRef.current = result.nextStarterUserId;

    // Broadcast the resolution — echoes back to this client too, which is what
    // kicks off the shared reveal choreography for everyone at once.
    await broadcastGameEvent({
      type: "CHALLENGE_RESOLVED",
      payload: {
        wasHonest: result.wasHonest,
        challengerUserId: user.id,
        loserUserId: result.loserUserId,
        livesLost: result.livesLost,
        shielded: result.shielded,
        newLives: result.newLives,
        isEliminated: result.isEliminated,
        revealedRoll: result.revealedRoll,
        declared: result.declared,
      },
    });

    if (!result.shielded) {
      await broadcastGameEvent({
        type: "LIFE_LOST",
        payload: {
          userId: result.loserUserId,
          newLives: result.newLives,
          isEliminated: result.isEliminated,
        },
      });
    }

    if (result.winnerUserId) {
      await broadcastGameEvent({
        type: "GAME_OVER",
        payload: { winnerUserId: result.winnerUserId },
      });
    }
  }

  async function dismissVerdict() {
    if (verdictHandledRef.current) return;
    verdictHandledRef.current = true;
    if (verdictAutoRef.current) clearTimeout(verdictAutoRef.current);
    setShowVerdict(false);

    const data = revealDataRef.current;
    if (!data || !user) return;

    // Only the challenger drives the next round; everyone else just closes the card
    const iAmChallenger = data.challengerUserId === user.id;
    if (!iAmChallenger || useStore.getState().winnerId) return;

    // The server already picked the opener: the player after the loser
    if (nextStarterRef.current) await startNextRound(nextStarterRef.current);
  }

  async function startNextRound(starterUserId: string) {
    // The server picked the starter (always an active seat); every seat keeps
    // its place, so this doesn't wait on the LIFE_LOST echo
    const playerOrder = roundPlayerOrder(useStore.getState().gamePlayers, starterUserId);

    await broadcastGameEvent({
      type: "ROUND_STARTED",
      payload: { currentTurnUserId: starterUserId, playerOrder },
    });
  }

  // ---------- Render ----------

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={C.accent} size="large" />
      </View>
    );
  }

  const loserIsYou = revealData?.loserUserId === user?.id;
  const loserName = loserIsYou
    ? "You"
    : gamePlayers.find((p) => p.userId === revealData?.loserUserId)?.displayName ?? "Someone";
  const challengerIsYou = revealData?.challengerUserId === user?.id;
  const revealChallengerName = challengerIsYou
    ? "You"
    : gamePlayers.find((p) => p.userId === revealData?.challengerUserId)?.displayName ?? "Someone";

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <RoomBackdrop />

      {/* ── Verdict sheet ── */}
      {showVerdict && revealData && (
        <VerdictSheet
          wasHonest={revealData.wasHonest}
          challengerName={revealChallengerName}
          loserName={loserName}
          loserIsYou={loserIsYou}
          livesLost={revealData.livesLost}
          shielded={revealData.shielded}
          isEliminated={revealData.isEliminated}
          revealedRoll={revealData.revealedRoll as Roll}
          declared={revealData.declared}
          onContinue={dismissVerdict}
        />
      )}

      {/* ── Game over overlay (waits for the verdict card to be dismissed) ── */}
      {phase === "game_over" && !showVerdict && (
        <View
          style={{
            position: "absolute", top: 0, bottom: 0, left: 0, right: 0,
            backgroundColor: C.scrim,
            alignItems: "center", justifyContent: "center", zIndex: 300,
            paddingHorizontal: 24,
          }}
        >
          <View
            style={{
              backgroundColor: C.card, borderRadius: 22, padding: 32,
              width: "100%", maxWidth: 380, alignItems: "center",
              borderWidth: 1, borderColor: C.border,
            }}
          >
            <Text style={{ fontFamily: DISPLAY, fontSize: 48, marginBottom: 10 }}>🏆</Text>
            <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.fgFaint, textTransform: "uppercase", marginBottom: 8 }}>
              Game over
            </Text>
            <Text style={{ fontFamily: DISPLAY, color: C.fg, fontSize: 26, fontWeight: "700", letterSpacing: -0.5, marginBottom: 6, textAlign: "center" }}>
              {winner?.userId === user?.id ? "You win." : `${winner?.displayName ?? "Someone"} wins.`}
            </Text>
            <Text style={{ fontFamily: MONO, color: C.fgMuted, fontSize: 12, marginBottom: 22 }}>
              Last one standing.
            </Text>

            {/* Add players you just played (quick-match lobbies = strangers) */}
            {isQuickMatchRef.current && gamePlayers.some((p) => p.userId !== user?.id) && (
              <View style={{ alignSelf: "stretch", marginBottom: 22 }}>
                <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 8 }}>
                  Add players
                </Text>
                {gamePlayers.filter((p) => p.userId !== user?.id).map((p) => {
                  const added = friendAdded.has(p.userId);
                  return (
                    <View key={p.userId} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 7 }}>
                      <Text style={{ fontFamily: DISPLAY, flex: 1, color: C.fg, fontSize: 14 }} numberOfLines={1}>{p.displayName}</Text>
                      <TouchableOpacity
                        disabled={added}
                        onPress={async () => {
                          if (!user) return;
                          setFriendAdded((prev) => new Set(prev).add(p.userId));
                          await sendRequest(p.userId, user.id);
                        }}
                        style={{ borderWidth: 1, borderColor: added ? C.border : C.accent, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 14 }}
                      >
                        <Text style={{ fontFamily: MONO, fontSize: 12, color: added ? C.fgFaint : C.accent }}>{added ? "Sent" : "+ Add"}</Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            )}

            <TouchableOpacity
              style={{ backgroundColor: C.primary, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 40, alignSelf: "stretch", alignItems: "center" }}
              onPress={goBack}
            >
              <Text style={{ fontFamily: DISPLAY, color: C.onPrimary, fontWeight: "600", fontSize: 15 }}>Back to Lobby</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── Header ── */}
      <SafeAreaView>
        <View style={{ flexDirection: "row", height: 3 }}>
          <View style={{ flex: 1, backgroundColor: C.accent }} />
          <View style={{ flex: 1, backgroundColor: C.danger }} />
          <View style={{ flex: 1, backgroundColor: C.warn }} />
        </View>
        <View
          style={{
            flexDirection: "row", alignItems: "center",
            paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4,
          }}
        >
          <TouchableOpacity
            onPress={handleBack}
            accessibilityLabel="Leave the table"
            style={{ padding: 6, marginRight: 10 }}
          >
            <Ionicons name="arrow-back" size={20} color={C.fg} />
          </TouchableOpacity>
          <View style={{ backgroundColor: C.logoBadge, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, marginRight: 10 }}>
            <Image
              source={require("../../assets/mia-logo.png")}
              style={{ width: 38, height: 21, resizeMode: "contain" }}
            />
          </View>
          <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", flex: 1 }}>
            Live table
          </Text>
          {!amIActive && phase !== "game_over" && (
            <View
              style={{
                backgroundColor: C.surface, borderWidth: 1, borderColor: isSeated ? C.danger : C.border,
                borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4,
              }}
            >
              <Text style={{ fontFamily: MONO, color: isSeated ? C.danger : C.fgMuted, fontSize: 10, letterSpacing: 1, fontWeight: "700" }}>
                {isSeated ? "OUT · WATCHING" : "SPECTATING"}
              </Text>
            </View>
          )}
          <View style={{ marginLeft: 8 }}>
            <RollHistory
              entries={history}
              nameOf={(id) => id === user?.id ? "You" : gamePlayers.find((p) => p.userId === id)?.displayName ?? "Someone"}
            />
          </View>
        </View>
      </SafeAreaView>

      {/* ── Table + its floating banners ── */}
      <View>
        {/* Banners float over the top of the table instead of pushing it down,
            so the seats never jump when one comes and goes */}
        <View
          pointerEvents="none"
          style={{ position: "absolute", top: 6, left: 0, right: 0, alignItems: "center", gap: 6, zIndex: 60 }}
        >
          {!connected && (
            <View
              style={{
                backgroundColor: C.accent, borderRadius: 999,
                paddingVertical: 6, paddingHorizontal: 14,
                flexDirection: "row", alignItems: "center", gap: 8,
              }}
            >
              <ActivityIndicator size="small" color={C.onAccent} />
              <Text style={{ color: C.onAccent, fontFamily: MONO, fontSize: 12, fontWeight: "600" }}>
                Reconnecting…
              </Text>
            </View>
          )}
          {tableNotice && (
            <View
              style={{
                marginHorizontal: 20,
                backgroundColor: C.surface, borderWidth: 1, borderColor: C.danger,
                borderRadius: 999, paddingVertical: 7, paddingHorizontal: 16,
              }}
            >
              <Text style={{ fontFamily: MONO, color: C.danger, fontSize: 12, fontWeight: "700", letterSpacing: 0.5 }}>
                {tableNotice}
              </Text>
            </View>
          )}
        </View>

      {/* ── Rolled under: own up confirmation ── */}
      <ConfirmDialog
        visible={concedeConfirm}
        eyebrow="Rolled under"
        title="Show your dice and lose a life?"
        body={
          myActualRoll && currentDeclaration != null
            ? `Everyone sees your ${formatDeclaration(rollToDeclaration(myActualRoll))}, under ${formatDeclaration(currentDeclaration)}. You take a strike and the next player starts a new round.`
            : "You take a strike and the next player starts a new round."
        }
        confirmLabel="Take the strike"
        cancelLabel="Keep my turn"
        busy={conceding}
        onConfirm={concedeRoll}
        onCancel={() => setConcedeConfirm(false)}
      />

      {/* ── Leave confirmation ── */}
      <ConfirmDialog
        visible={leaveConfirm}
        eyebrow="Leave table"
        title="Are you sure you want to leave?"
        body={
          isRankedRef.current
            ? "You'll be out of this game, and it counts as a ranked loss. You can still come back to watch from the Play tab."
            : "You'll be out of this game. You can still come back to watch from the Play tab."
        }
        confirmLabel="Leave"
        busy={leaving}
        onConfirm={leaveGame}
        onCancel={() => setLeaveConfirm(false)}
      />

        <GameTable2
          players={tablePlayers}
          myId={user?.id ?? ""}
          currentId={currentTurnUserId}
          prevId={previousTurnUserId}
          callValue={currentDeclaration}
          flashId={flashUserId}
          myRoll={myActualRoll}
          peeking={peeking}
          isRolling={isRolling}
          onTogglePeek={() => setPeeking((p) => !p)}
          cupInteractive={isMyTurn && phase === "my_turn_declare" && !isPassing}
          revealRoll={revealData ? (revealData.revealedRoll as Roll) : xrayRoll}
          tableStyle={tableLook.tableStyle}
          cupTint={CUP_COLORS[tableLook.cupColor].tint}
          signSeed={roomId ?? ""}
          emotes={activeEmotes}
        />
        {/* Emotes pop from your seat, so spectators don't get the tray */}
        {isSeated && <EmotePicker onSend={sendEmote} bonusIds={isMia ? ["crown"] : undefined} />}
      </View>

      {/* ── Declaration input — right below the table ── */}
      {phase === "my_turn_declare" && isMyTurn && amIActive && !revealData && (
        <View style={{ marginTop: 2 }}>
          {isPassing && (
            <View style={{ alignItems: "center", marginBottom: 10, paddingHorizontal: 20 }}>
              <Text style={{ fontFamily: MONO, fontSize: 9, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 6 }}>
                Hot Potato — hand the cup to
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
                {gamePlayers.filter((p) => p.isActive && p.userId !== user?.id).map((p) => {
                  const selected = passTarget === p.userId;
                  return (
                    <TouchableOpacity
                      key={p.userId}
                      onPress={() => setPassTarget(p.userId)}
                      accessibilityState={{ selected }}
                      style={{
                        borderRadius: 8, borderWidth: 1.5, paddingVertical: 6, paddingHorizontal: 12,
                        borderColor: selected ? C.accent : C.border,
                        backgroundColor: selected ? C.surface2 : C.surface,
                      }}
                    >
                      <Text style={{ fontFamily: MONO, color: C.fg, fontSize: 13, fontWeight: selected ? "700" : "400" }}>
                        {p.displayName} · {p.lives}♥
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity onPress={() => setPassing(false)} style={{ marginTop: 6, padding: 4 }}>
                <Text style={{ fontFamily: MONO, fontSize: 10, color: C.fgFaint }}>cancel — roll instead</Text>
              </TouchableOpacity>
            </View>
          )}
          <DeclarationInput
            key={roundKey}
            currentDeclaration={currentDeclaration}
            onDeclare={handleDeclare}
            disabled={(isPassing && !passTarget) || cupBusy != null}
          />
          {rolledUnder && myActualRoll && (
            <TouchableOpacity
              onPress={() => setConcedeConfirm(true)}
              accessibilityLabel="Show your dice and take a strike"
              style={{ alignSelf: "center", marginTop: 8, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: C.danger }}
            >
              <Text style={{ fontFamily: MONO, fontSize: 11, color: C.danger, fontWeight: "700", letterSpacing: 0.5 }}>
                Rolled under? Show {formatDeclaration(rollToDeclaration(myActualRoll))} · take a strike
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* ── Table talk — fills the gap, gives way when the declare input is up ── */}
      <View style={{ flex: 1, minHeight: 0, overflow: "hidden", justifyContent: "center" }}>
        {sideColumnWidth(width) === 0 && <TableTagline seed={roomId ?? ""} />}
      </View>

      {/* ── Super Cups ── */}
      {myCups.length > 0 && amIActive && phase !== "game_over" && !revealData && (
        <View style={{ marginBottom: 12 }}>
          <SuperCupTray
            cups={myCups}
            states={cupStates}
            usable={canPlayCup}
            selected={reverseOn ? "purple" : null}
            busy={cupBusy}
            onPress={handleSuperCup}
          />
        </View>
      )}

      {/* ── Action panel ── */}
      <View style={{ paddingHorizontal: 20, paddingBottom: 34 }}>
        {cupNotice && (
          <Text style={{ fontFamily: MONO, color: C.warn, fontSize: 12, textAlign: "center", marginBottom: 8 }}>
            {cupNotice}
          </Text>
        )}
        {actionError && (
          <Text style={{ fontFamily: MONO, color: C.danger, fontSize: 12, textAlign: "center", marginBottom: 8 }}>
            {actionError}
          </Text>
        )}

        {/* Knocked out — say so plainly, then let them watch or go */}
        {isSeated && !amIActive && phase !== "game_over" && !outCardDismissed && (
          <View
            style={{
              backgroundColor: C.surface, borderRadius: 14, padding: 18,
              alignItems: "center", borderWidth: 1.5, borderColor: C.danger,
            }}
          >
            <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.danger, textTransform: "uppercase", fontWeight: "700" }}>
              Eliminated
            </Text>
            <Text style={{ fontFamily: DISPLAY, color: C.fg, fontSize: 20, fontWeight: "700", marginTop: 4 }}>
              You're out of this one.
            </Text>
            <Text style={{ fontFamily: MONO, color: C.fgMuted, fontSize: 12, marginTop: 4, textAlign: "center" }}>
              Stick around to see who takes it, or head back.
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14, alignSelf: "stretch" }}>
              <TouchableOpacity
                onPress={() => setOutCardDismissed(true)}
                style={{ flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: "center", backgroundColor: C.primary }}
              >
                <Text style={{ fontFamily: DISPLAY, color: C.onPrimary, fontWeight: "700", fontSize: 14 }}>Keep watching</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={goBack}
                style={{ flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: "center", borderWidth: 1.5, borderColor: C.secondary }}
              >
                <Text style={{ fontFamily: DISPLAY, color: C.secondary, fontWeight: "700", fontSize: 14 }}>Leave table</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Watching — knocked out (card put away) or a spectator */}
        {(!isSeated || (!amIActive && outCardDismissed)) && phase !== "game_over" && (
          <View
            style={{
              backgroundColor: C.surface, borderRadius: 14, padding: 14,
              alignItems: "center", borderWidth: 1, borderColor: C.border,
            }}
          >
            <Text style={{ fontFamily: MONO, color: C.fgMuted, fontSize: 12 }}>
              {currentPlayer ? (
                <>
                  Watching — cup is with{" "}
                  <Text style={{ color: C.fg, fontWeight: "700" }}>{currentPlayer.displayName}</Text>
                  {secondsLeft != null && (
                    <Text style={{ color: secondsLeft <= CLOCK_WARN_SECONDS ? C.danger : C.fgMuted, fontWeight: "700" }}>
                      {"  "}{secondsLeft}s
                    </Text>
                  )}
                </>
              ) : "Watching the table"}
            </Text>
          </View>
        )}

        {/* Waiting / starting */}
        {amIActive && phase === "waiting" && !revealData && (
          <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10, padding: 14 }}>
            <ActivityIndicator color={C.accent} size="small" />
            <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 12 }}>Starting round…</Text>
          </View>
        )}

        {/* Reveal in progress */}
        {amIActive && (phase === "waiting" || phase === "challenge_pending") && revealData && (
          <View style={{ alignItems: "center", padding: 14 }}>
            <Text style={{ fontFamily: MONO, color: C.fgMuted, fontSize: 12, letterSpacing: 1 }}>
              The cup comes up…
            </Text>
          </View>
        )}

        {/* Other player's turn */}
        {amIActive && phase === "others_turn" && currentPlayer && (
          <View
            style={{
              backgroundColor: C.surface, borderRadius: 14, padding: 14,
              alignItems: "center", borderWidth: 1, borderColor: C.border,
            }}
          >
            <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 12 }}>
              Cup is with{" "}
              <Text style={{ color: C.fg, fontWeight: "700" }}>
                {currentPlayer.displayName}
              </Text>
              …
              {secondsLeft != null && (
                <Text style={{ color: secondsLeft <= CLOCK_WARN_SECONDS ? C.danger : C.fgMuted, fontWeight: "700" }}>
                  {"  "}{secondsLeft}s
                </Text>
              )}
            </Text>
          </View>
        )}

        {/* Challenge pending — before the resolution arrives */}
        {amIActive && phase === "challenge_pending" && !revealData && (
          <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10, padding: 14 }}>
            <ActivityIndicator color={C.danger} size="small" />
            <Text style={{ fontFamily: MONO, color: C.danger, fontSize: 12, fontWeight: "700", letterSpacing: 1 }}>
              {challengerName ? `${challengerName} pulled it!` : "Pulling it…"}
            </Text>
          </View>
        )}

        {/* My turn — roll or pull it */}
        {amIActive && phase === "my_turn_pre_roll" && (
          <View>
            <Text style={{ fontFamily: MONO, color: C.accent, textAlign: "center", fontWeight: "700", fontSize: 11, letterSpacing: 3, textTransform: "uppercase", marginBottom: 12 }}>
              Your turn
              {secondsLeft != null && (
                <Text style={{ color: secondsLeft <= CLOCK_WARN_SECONDS ? C.danger : C.fgMuted }}>
                  {" · "}{secondsLeft}s
                </Text>
              )}
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {canPullIt && (
                <TouchableOpacity
                  style={{
                    flex: 1, borderRadius: 14, paddingVertical: 16, alignItems: "center",
                    borderWidth: 1.5, borderColor: C.danger,
                  }}
                  onPress={handlePullIt}
                >
                  <Text style={{ fontFamily: DISPLAY, color: C.danger, fontWeight: "700", fontSize: 15 }}>Pull It</Text>
                  <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 9, marginTop: 2 }}>call the bluff</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={{
                  flex: 1, borderRadius: 14, paddingVertical: 16,
                  alignItems: "center", backgroundColor: C.primary,
                }}
                onPress={() => handleRoll()}
              >
                <Text style={{ fontFamily: DISPLAY, color: C.onPrimary, fontWeight: "700", fontSize: 15 }}>Roll</Text>
                <Text style={{ fontFamily: MONO, color: C.onPrimaryMuted, fontSize: 9, marginTop: 2 }}>
                  {currentDeclaration != null ? `then meet or beat ${formatDeclaration(currentDeclaration)}` : "open the round"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* My turn — declaring; peek hint lives on the cup itself */}
        {amIActive && phase === "my_turn_declare" && (
          <Text style={{ fontFamily: MONO, color: C.fgFaint, fontSize: 10, textAlign: "center", letterSpacing: 1 }}>
            {secondsLeft != null && (
              <Text style={{ color: secondsLeft <= CLOCK_WARN_SECONDS ? C.danger : C.fgMuted, fontWeight: "700" }}>
                {secondsLeft}s · {" "}
              </Text>
            )}
            {isPassing
              ? "You haven't seen these dice — call it blind."
              : reverseOn
                ? "Reverse is on — your call goes back the other way."
                : "Peek under the cup, then declare — truth optional."}
          </Text>
        )}
      </View>
    </View>
  );
}
