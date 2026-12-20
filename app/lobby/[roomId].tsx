import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View, SafeAreaView } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/services/supabase";
import { useStore } from "@/services/store";
import { leaveLobby, setSuperCups, setTableLook, startGame } from "@/services/roomService";
import { SkullAvatar } from "@/components/SkullAvatar";
import { TableLookPicker } from "@/components/TableLookPicker";
import { GameModePicker } from "@/components/GameModePicker";
import { resolveAvatar, type Avatar } from "@/utils/avatar";
import { isQuickMatch, isRanked, QUICKMATCH_SECONDS } from "@/utils/roomType";
import { resolveTableLook, type TableLook } from "@/utils/tableLook";

import { COLORS, FONT, avatarColor } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

type Room = {
  id: string;
  code: string;
  host_id: string;
  status: string;
  type: string;
  max_players: number;
  created_at: string;
  table_style: string;
  cup_color: string;
  super_cups: boolean;
};

type LobbyPlayer = {
  id: string;
  user_id: string;
  display_name: string;
  avatar: Avatar;
};

const MIN_PLAYERS = 2;
// Realtime can miss a change (a phone's socket drops while it waits here), so
// the lobby also re-reads itself on this interval
const LOBBY_POLL_MS = 4000;

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, "0")}`;
}

export default function LobbyScreen() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const router = useRouter();
  const { user } = useStore();

  const [room,    setRoom]    = useState<Room | null>(null);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const startingRef = useRef(false);
  const loadSeqRef = useRef(0);

  const loadPlayers = useCallback(async () => {
    if (!roomId) return;
    // Loads overlap (every join fires one); only the newest may set the list,
    // or a slow, older read can roll the lobby back to fewer players
    const seq = ++loadSeqRef.current;
    const { data: rp } = await supabase
      .from("room_players").select("id, user_id").eq("room_id", roomId);
    if (seq !== loadSeqRef.current) return;
    if (!rp?.length) { setPlayers([]); return; }
    const { data: profiles } = await supabase
      .from("profiles").select("id, display_name, avatar_skull, avatar_tint").in("id", rp.map((p) => p.user_id));
    if (seq !== loadSeqRef.current) return;
    setPlayers(rp.map((p) => {
      const profile = profiles?.find((pr) => pr.id === p.user_id);
      return {
        id: p.id,
        user_id: p.user_id,
        display_name: profile?.display_name ?? "Unknown",
        avatar: resolveAvatar(profile ?? { id: p.user_id }),
      };
    }));
  }, [roomId]);

  const handleStart = useCallback(async () => {
    if (startingRef.current || !roomId) return;
    startingRef.current = true;
    setStarting(true);
    setStartError(null);
    const { error } = await startGame(roomId);
    // Let the host (or the countdown) try again, against a fresh player list
    if (error) {
      startingRef.current = false;
      setStarting(false);
      setStartError(error);
      loadPlayers();
    }
  }, [roomId, loadPlayers]);

  // After a web refresh there's no history to go back to
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/play" as never);
  }

  useEffect(() => {
    if (!roomId) return;
    async function init() {
      const { data: roomData } = await supabase.from("rooms").select("*").eq("id", roomId).single();
      if (!roomData) { goBack(); return; }
      if (roomData.status === "active") { router.replace(`/game/${roomId}` as never); return; }
      setRoom(roomData as Room);
      await loadPlayers();
    }
    init();
  }, [roomId, loadPlayers]);

  useEffect(() => {
    if (!roomId) return;
    const channel = supabase.channel(`lobby:${roomId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "room_players", filter: `room_id=eq.${roomId}` }, () => loadPlayers())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, (payload) => {
        const updated = payload.new as Room;
        setRoom(updated);
        if (updated.status === "active") router.replace(`/game/${roomId}` as never);
      })
      .subscribe((status) => {
        // The room may have started (or players joined) before the channel
        // was live — catch up so no one is left waiting in a started lobby
        if (status === "SUBSCRIBED") refresh();
      });

    async function refresh() {
      loadPlayers();
      const { data } = await supabase.from("rooms").select("*").eq("id", roomId).single();
      if (!data) return;
      setRoom(data as Room);
      if (data.status === "active") router.replace(`/game/${roomId}` as never);
    }
    const poll = setInterval(refresh, LOBBY_POLL_MS);

    return () => { clearInterval(poll); supabase.removeChannel(channel); };
  }, [roomId, loadPlayers]);

  useEffect(() => {
    if (!room || !isQuickMatch(room.type)) return;
    if (players.length >= room.max_players) handleStart();
  }, [players.length, room, handleStart]);

  useEffect(() => {
    if (!room || !isQuickMatch(room.type)) return;
    const deadline = new Date(room.created_at).getTime() + QUICKMATCH_SECONDS * 1000;
    function tick() {
      const remaining = Math.max(0, deadline - Date.now());
      setTimeLeft(Math.ceil(remaining / 1000));
      if (remaining <= 0 && players.length >= MIN_PLAYERS) handleStart();
    }
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [room, players.length, handleStart]);

  const isHost  = user?.id === room?.host_id;
  const canStart = players.length >= MIN_PLAYERS;

  // Optimistic — the rooms UPDATE subscription confirms it for everyone
  const changeLook = useCallback((patch: Partial<TableLook>) => {
    if (!roomId) return;
    setRoom((r) => r && {
      ...r,
      table_style: patch.tableStyle ?? r.table_style,
      cup_color: patch.cupColor ?? r.cup_color,
    });
    setTableLook(roomId, patch);
  }, [roomId]);

  const changeMode = useCallback((superCups: boolean) => {
    if (!roomId) return;
    setRoom((r) => r && { ...r, super_cups: superCups });
    setSuperCups(roomId, superCups);
  }, [roomId]);

  if (!room) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={C.accent} size="large" />
      </View>
    );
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
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 }}>
          <TouchableOpacity
            onPress={() => {
              // Free the seat so a quick match doesn't start with a ghost
              if (roomId && user) leaveLobby(roomId, user.id);
              goBack();
            }}
            accessibilityLabel="Leave lobby"
            style={{ padding: 6, marginRight: 10 }}
          >
            <Ionicons name="arrow-back" size={22} color={C.fgMuted} />
          </TouchableOpacity>
          <Text style={{ fontFamily: DISPLAY, flex: 1, fontSize: 18, fontWeight: "700", color: C.fg, letterSpacing: -0.5 }}>
            {room.type === "quickmatch" ? "Quick Match" : room.type === "quickmatch_super" ? "Quick Match · Super Cups" : "Lobby"}
          </Text>
          <View style={{
            flexDirection: "row", alignItems: "center", gap: 6,
            backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
            borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5,
          }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.success }} />
            <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgMuted }}>
              {players.length}/{room.max_players}
            </Text>
          </View>
        </View>

        {/* Cards + players scroll; the action stays pinned below */}
        <ScrollView style={{ flex: 1 }}>

        {/* ── Room code card (private) ── */}
        {room.type === "private" && (
          <View style={{
            marginHorizontal: 20, marginBottom: 16,
            backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
            borderRadius: 16, padding: 24, alignItems: "center",
          }}>
            <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.fgFaint, textTransform: "uppercase", marginBottom: 12 }}>
              Table Code
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 38, fontWeight: "700", color: C.warn, letterSpacing: 10 }}>
              {room.code}
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgFaint, marginTop: 12 }}>
              Share to invite players
            </Text>
          </View>
        )}

        {/* ── Quickmatch countdown card ── */}
        {isQuickMatch(room.type) && timeLeft !== null && (
          <View style={{
            marginHorizontal: 20, marginBottom: 16,
            backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
            borderRadius: 16, padding: 24, alignItems: "center",
          }}>
            <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.fgFaint, textTransform: "uppercase", marginBottom: 12 }}>
              {starting ? "Starting…" : "Game starts in"}
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 52, fontWeight: "700", color: C.accent, letterSpacing: -1 }}>
              {starting ? "—" : formatTime(timeLeft)}
            </Text>
            {!canStart && (
              <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgFaint, marginTop: 12 }}>
                Waiting for at least {MIN_PLAYERS} players
              </Text>
            )}
          </View>
        )}

        {/* ── Table look ── */}
        <TableLookPicker
          look={resolveTableLook(room)}
          editable={room.type === "private" && isHost}
          caption={isQuickMatch(room.type) ? "Dealt at random" : "Host's pick"}
          onChange={changeLook}
        />

        {/* ── Game mode (a quick match's mode comes from its room type) ── */}
        <GameModePicker
          superCups={room.super_cups}
          ranked={isRanked(room.type)}
          editable={room.type === "private" && isHost}
          onChange={changeMode}
        />

        {/* ── Player list ── */}
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.fgFaint, textTransform: "uppercase", marginBottom: 12 }}>
            Players
          </Text>

          {players.map((p) => {
            const isPlayerHost = p.user_id === room.host_id;
            const isMe = p.user_id === user?.id;
            return (
              <View
                key={p.id}
                style={{
                  flexDirection: "row", alignItems: "center",
                  backgroundColor: C.surface, borderWidth: 1,
                  borderColor: isMe ? C.accent : C.border,
                  borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
                  marginBottom: 8,
                }}
              >
                {/* Avatar */}
                <View style={{
                  width: 36, height: 36, borderRadius: 18,
                  backgroundColor: C.surface2, borderWidth: 1,
                  borderColor: isPlayerHost && room.type === "private" ? C.accent : C.border,
                  alignItems: "center", justifyContent: "center", marginRight: 12,
                }}>
                  <SkullAvatar skull={p.avatar.skull} size={26} color={avatarColor(p.avatar.tint)} />
                </View>

                <Text style={{ fontFamily: DISPLAY, flex: 1, color: C.fg, fontSize: 15, fontWeight: isMe ? "600" : "400" }}>
                  {p.display_name}
                </Text>

                {/* Badges */}
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {isPlayerHost && room.type === "private" && (
                    <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 1, color: C.accent, textTransform: "uppercase" }}>
                      host
                    </Text>
                  )}
                  {isMe && (
                    <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 1, color: C.fgFaint, textTransform: "uppercase" }}>
                      you
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        </ScrollView>

        {/* ── Bottom action ── */}
        <View style={{ paddingHorizontal: 20, paddingBottom: 32, paddingTop: 16 }}>
          {startError && (
            <Text style={{ fontFamily: MONO, fontSize: 12, color: C.danger, textAlign: "center", marginBottom: 10 }}>
              {startError}
            </Text>
          )}
          {room.type === "private" && isHost && (
            <TouchableOpacity
              onPress={handleStart}
              disabled={!canStart || starting}
              style={{
                backgroundColor: canStart ? C.accent : C.surface2,
                borderWidth: canStart ? 0 : 1,
                borderColor: C.border,
                borderRadius: 12,
                paddingVertical: 15,
                alignItems: "center",
                opacity: starting ? 0.7 : 1,
              }}
            >
              {starting ? (
                <ActivityIndicator color={C.onPrimary} />
              ) : (
                <Text style={{ fontFamily: DISPLAY, color: canStart ? C.onPrimary : C.fgFaint, fontWeight: "600", fontSize: 15 }}>
                  {canStart ? "Start Game" : `Need at least ${MIN_PLAYERS} players`}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {room.type === "private" && !isHost && (
            <View style={{ alignItems: "center", gap: 8 }}>
              <ActivityIndicator color={C.fgFaint} size="small" />
              <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgFaint }}>
                Waiting for host to start…
              </Text>
            </View>
          )}
        </View>

      </SafeAreaView>
    </View>
  );
}
