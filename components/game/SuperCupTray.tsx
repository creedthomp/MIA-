import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { CupArt } from "@/components/game2/CupArt";
import { SUPER_CUPS, type SuperCupId } from "@/utils/superCups";

import { COLORS, FONT, SUPER_CUP_TINTS } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

export type SuperCupState = "used" | "armed";

interface SuperCupTrayProps {
  cups: SuperCupId[];                                    // owned
  states: Partial<Record<SuperCupId, SuperCupState>>;
  usable: (id: SuperCupId) => boolean;                   // playable right now
  selected: SuperCupId | null;                           // toggled on, applies at declare
  busy: SuperCupId | null;
  onPress: (id: SuperCupId) => void;
}

// The player's owned Super Cups, one chip each. One plays per game; the
// spent cup dims furthest, the rest stay dimmed until next game.
export function SuperCupTray({ cups, states, usable, selected, busy, onPress }: SuperCupTrayProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      {cups.map((id) => {
        const state = states[id];
        const enabled = !state && usable(id) && busy == null;
        const isSelected = selected === id;
        return (
          <TouchableOpacity
            key={id}
            disabled={!enabled}
            onPress={() => onPress(id)}
            accessibilityLabel={`${SUPER_CUPS[id].name}: ${SUPER_CUPS[id].blurb}`}
            accessibilityState={{ disabled: !enabled, selected: isSelected }}
            style={{
              flexDirection: "row", alignItems: "center", gap: 6,
              backgroundColor: C.surface, borderRadius: 10, borderWidth: 1.5,
              borderColor: isSelected || state === "armed" ? SUPER_CUP_TINTS[id] : C.border,
              paddingVertical: 6, paddingHorizontal: 10,
              opacity: state === "used" ? 0.35 : enabled || isSelected || state === "armed" ? 1 : 0.55,
            }}
          >
            {busy === id
              ? <ActivityIndicator size="small" color={C.fgMuted} />
              : <CupArt tint={SUPER_CUP_TINTS[id]} scale={0.26} />}
            <View>
              <Text style={{ fontFamily: DISPLAY, color: C.fg, fontSize: 13, fontWeight: "600" }}>{SUPER_CUPS[id].title}</Text>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: C.fgFaint }}>
                {state === "used" ? "used" : state === "armed" ? "armed" : isSelected ? "on" : SUPER_CUPS[id].name.toLowerCase()}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
