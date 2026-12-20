import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { formatDeclaration } from "@/utils/declarations";
import { rollToDeclaration } from "@/utils/dice";
import type { RealtimeEvent } from "@/types/realtimeEvents";

import { COLORS, FONT } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

const PANEL_W = 280;

// The table events the history keeps
export type HistoryEvent = Extract<
  RealtimeEvent,
  { type: "ROUND_STARTED" | "ROLL_DECLARED" | "CHALLENGE_RESOLVED" | "TURN_TIMED_OUT" | "ROLL_CONCEDED" | "PLAYER_LEFT" }
>;

export interface HistoryEntry {
  id: number;
  event: HistoryEvent;
}

const HISTORY_TYPES = new Set<RealtimeEvent["type"]>([
  "ROUND_STARTED", "ROLL_DECLARED", "CHALLENGE_RESOLVED", "TURN_TIMED_OUT", "ROLL_CONCEDED", "PLAYER_LEFT",
]);

export function isHistoryEvent(e: RealtimeEvent): e is HistoryEvent {
  return HISTORY_TYPES.has(e.type);
}

interface RollHistoryProps {
  entries: HistoryEntry[];          // oldest first
  nameOf: (userId: string) => string;
}

// This game's calls, pulls and strikes, newest first, in a dropdown pinned
// under its toggle. A tap anywhere off the panel closes it.
export function RollHistory({ entries, nameOf }: RollHistoryProps) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ right: number; top: number } | null>(null);
  const toggleRef = useRef<View>(null);
  const { width, height } = useWindowDimensions();

  useEffect(() => { setOpen(false); }, [width, height]);

  function toggle() {
    if (open) { setOpen(false); return; }
    toggleRef.current?.measureInWindow((x, y, w, h) => {
      setAnchor({ right: width - (x + w), top: y + h + 6 });
      setOpen(true);
    });
  }

  // Grouped by round, newest round first; plays before the first round seen
  // here (joined mid-round) go under "Earlier"
  const rounds: { round: number; items: HistoryEntry[] }[] = [{ round: 0, items: [] }];
  for (const e of entries) {
    if (e.event.type === "ROUND_STARTED") rounds.push({ round: rounds.length, items: [] });
    else rounds[rounds.length - 1].items.push(e);
  }
  const groups = rounds.filter((g) => g.items.length > 0).reverse();

  return (
    <>
      <View ref={toggleRef} collapsable={false}>
        <TouchableOpacity
          onPress={toggle}
          accessibilityLabel="Roll history"
          style={{
            flexDirection: "row", alignItems: "center", gap: 5,
            borderWidth: 1, borderColor: open ? C.fgFaint : C.border, backgroundColor: C.surface,
            borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5,
          }}
        >
          <Ionicons name="time-outline" size={14} color={C.fgMuted} />
          <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 1, color: C.fgMuted, fontWeight: "700" }}>HISTORY</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={12} color={C.fgMuted} />
        </TouchableOpacity>
      </View>

      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          accessibilityLabel="Close history"
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
        />
        {anchor && (
          <View
            style={{
              position: "absolute", right: anchor.right, top: anchor.top,
              width: Math.min(PANEL_W, width - 24), maxHeight: Math.max(160, height * 0.5),
              backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14,
              shadowColor: C.shadow, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
            }}
          >
            {groups.length === 0 ? (
              <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgFaint, padding: 16 }}>No rolls yet.</Text>
            ) : (
              <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
                {groups.map((g) => (
                  <View key={g.round}>
                    <Text style={{ fontFamily: DISPLAY, fontSize: 11, letterSpacing: 1.5, color: C.fgFaint, textTransform: "uppercase", paddingHorizontal: 14, paddingTop: 8, paddingBottom: 4 }}>
                      {g.round === 0 ? "Earlier" : `Round ${g.round}`}
                    </Text>
                    {[...g.items].reverse().map((e) => <HistoryRow key={e.id} event={e.event} nameOf={nameOf} />)}
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        )}
      </Modal>
    </>
  );
}

function HistoryRow({ event, nameOf }: { event: HistoryEvent; nameOf: (id: string) => string }) {
  if (event.type === "ROUND_STARTED") return null;

  let text: string;
  let strike: string | null = null;
  switch (event.type) {
    case "ROLL_DECLARED":
      text = `${nameOf(event.payload.userId)} called ${formatDeclaration(event.payload.declaration)}`;
      break;
    case "CHALLENGE_RESOLVED": {
      const p = event.payload;
      const dice = formatDeclaration(rollToDeclaration(p.revealedRoll));
      text = `${nameOf(p.challengerUserId)} pulled it — dice were ${dice}, ${p.wasHonest ? "honest" : "a bluff"}`;
      strike = p.shielded ? `${nameOf(p.loserUserId)} shielded` : `${nameOf(p.loserUserId)} −1`;
      break;
    }
    case "ROLL_CONCEDED":
      text = `${nameOf(event.payload.userId)} rolled ${formatDeclaration(rollToDeclaration(event.payload.roll))}, under ${formatDeclaration(event.payload.declared)}`;
      strike = `${nameOf(event.payload.userId)} −1`;
      break;
    case "TURN_TIMED_OUT":
      text = `${nameOf(event.payload.userId)} ran out of time`;
      strike = `${nameOf(event.payload.userId)} −1`;
      break;
    case "PLAYER_LEFT":
      text = `${nameOf(event.payload.userId)} left the table`;
      break;
  }

  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 5 }}>
      <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fg, lineHeight: 17 }}>{text}</Text>
      {strike && <Text style={{ fontFamily: MONO, fontSize: 11, color: C.danger, fontWeight: "700" }}>{strike}</Text>}
    </View>
  );
}
