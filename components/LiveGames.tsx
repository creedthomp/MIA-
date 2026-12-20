import { useCallback, useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { useFocusEffect } from "expo-router";
import { fetchLiveTables, fetchMyLiveGame, type LiveTable, type MyLiveGame } from "@/services/roomService";

import { COLORS, FONT } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

// The hub refreshes these on this beat while it's open
const REFRESH_MS = 15_000;

interface LiveGamesProps {
  userId: string;
  onOpenGame: (roomId: string) => void;
}

// Hub: get back into the game you're playing (or watch it after you've left),
// or watch a live table
export function LiveGames({ userId, onOpenGame }: LiveGamesProps) {
  const [myGame, setMyGame] = useState<MyLiveGame | null>(null);
  const [tables, setTables] = useState<LiveTable[]>([]);

  const load = useCallback(async () => {
    const [mine, live] = await Promise.all([fetchMyLiveGame(userId), fetchLiveTables(userId)]);
    setMyGame(mine);
    setTables(live);
  }, [userId]);

  // Reads on coming back to the hub (e.g. out of a game), then refreshes —
  // only while the hub is on screen, not under a game in the stack
  useFocusEffect(useCallback(() => {
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]));

  if (!myGame && tables.length === 0) return null;

  return (
    <View style={{ marginTop: 20 }}>
      {myGame && (
        <TouchableOpacity
          onPress={() => onOpenGame(myGame.roomId)}
          accessibilityRole="button"
          style={{
            flexDirection: "row", alignItems: "center", gap: 12,
            backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.warn,
            borderRadius: 14, padding: 16, marginBottom: 16,
          }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.warn }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: "600", color: C.warn }}>
              {myGame.playing ? "Rejoin your game" : "Watch your game"}
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgMuted, marginTop: 2 }}>
              {myGame.playing ? "You still have a seat at a table in play." : "You're out, but your table is still playing."}
            </Text>
          </View>
          <Text style={{ fontFamily: MONO, fontSize: 12, fontWeight: "700", color: C.warn }}>
            {myGame.playing ? "Back in →" : "Watch →"}
          </Text>
        </TouchableOpacity>
      )}

      {tables.length > 0 && (
        <>
          <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 8 }}>
            Live now — watch a table
          </Text>
          {tables.map((t) => (
            <View
              key={t.roomId}
              style={{
                flexDirection: "row", alignItems: "center", gap: 10,
                paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.borderSoft,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.danger }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: MONO, fontSize: 13, color: C.fg }} numberOfLines={1}>
                  {t.players.join(" · ")}
                </Text>
                <Text style={{ fontFamily: MONO, fontSize: 11, color: C.fgFaint, marginTop: 1 }}>
                  {t.type === "quickmatch_super" ? "Super Cup Match" : "Quick Match"} · {t.players.length} players
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => onOpenGame(t.roomId)}
                style={{ borderWidth: 1.5, borderColor: C.accent, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14 }}
              >
                <Text style={{ fontFamily: MONO, fontSize: 12, fontWeight: "700", color: C.accent }}>Watch</Text>
              </TouchableOpacity>
            </View>
          ))}
        </>
      )}
    </View>
  );
}
