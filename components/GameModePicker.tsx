import { Text, TouchableOpacity, View } from "react-native";
import { CupArt } from "@/components/game2/CupArt";
import { SUPER_CUP_IDS } from "@/utils/superCups";

import { COLORS, FONT, SUPER_CUP_TINTS } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

interface GameModePickerProps {
  superCups: boolean;
  ranked: boolean;
  editable: boolean; // host of a private room
  onChange: (superCups: boolean) => void;
}

const MODES = [
  { superCups: false, label: "Classic",    blurb: "Pure dice and bluffing." },
  { superCups: true,  label: "Super Cups", blurb: "Each player may play one owned Super Cup per game." },
] as const;

// Lobby card: classic vs Super Cups. Everyone sees it; only the host changes it.
export function GameModePicker({ superCups, ranked, editable, onChange }: GameModePickerProps) {
  return (
    <View style={{
      marginHorizontal: 20, marginBottom: 16,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
      borderRadius: 16, padding: 16, gap: 12,
    }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.fgFaint, textTransform: "uppercase" }}>
          Game mode
        </Text>
        {superCups && (
          <View style={{ flexDirection: "row", gap: 2 }}>
            {SUPER_CUP_IDS.map((id) => <CupArt key={id} tint={SUPER_CUP_TINTS[id]} scale={0.22} />)}
          </View>
        )}
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        {MODES.map((m) => {
          const selected = m.superCups === superCups;
          if (!editable && !selected) return null;
          return (
            <TouchableOpacity
              key={m.label}
              disabled={!editable}
              onPress={() => onChange(m.superCups)}
              accessibilityState={{ selected }}
              style={{
                flex: 1, borderRadius: 12, padding: 12, gap: 4,
                backgroundColor: C.surface2, borderWidth: 2,
                borderColor: selected ? C.accent : C.borderSoft,
              }}
            >
              <Text style={{ fontFamily: DISPLAY, color: C.fg, fontSize: 15, fontWeight: "600" }}>{m.label}</Text>
              <Text style={{ fontFamily: MONO, fontSize: 10, color: C.fgMuted, lineHeight: 14 }}>{m.blurb}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={{ fontFamily: MONO, fontSize: 11, color: ranked ? C.accent : C.fgMuted, lineHeight: 16 }}>
        {ranked
          ? "Ranked — counts toward trophies and the leaderboard."
          : "Unranked — doesn't count toward trophies or the leaderboard."}
      </Text>
    </View>
  );
}
