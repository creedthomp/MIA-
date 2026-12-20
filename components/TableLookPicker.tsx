import { Text, TouchableOpacity, View } from "react-native";
import { TableFelt } from "@/components/game2/TableFelt";
import { CupArt } from "@/components/game2/CupArt";
import { CUP_COLOR_IDS, TABLE_STYLE_IDS, type TableLook } from "@/utils/tableLook";

import { COLORS, CUP_COLORS, FONT, TABLE_STYLES } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

interface TableLookPickerProps {
  look: TableLook;
  editable: boolean;  // host of a private room
  caption: string;    // shown when not editable, e.g. "Host's pick"
  onChange: (look: Partial<TableLook>) => void;
}

function Label({ children }: { children: string }) {
  return (
    <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.fgFaint, textTransform: "uppercase" }}>
      {children}
    </Text>
  );
}

// Lobby card: live preview of the room's felt + cup, with pickers for the host
export function TableLookPicker({ look, editable, caption, onChange }: TableLookPickerProps) {
  return (
    <View style={{
      marginHorizontal: 20, marginBottom: 16,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
      borderRadius: 16, padding: 16, gap: 14,
    }}>
      {/* Preview */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View style={{ width: 132, height: 66, alignItems: "center", justifyContent: "center" }}>
          <View style={{ position: "absolute" }}>
            <TableFelt width={132} height={66} rail={6} tableStyle={look.tableStyle} />
          </View>
          <CupArt tint={CUP_COLORS[look.cupColor].tint} scale={0.42} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Label>Table</Label>
          <Text style={{ fontFamily: DISPLAY, color: C.fg, fontSize: 15, fontWeight: "600" }}>
            {TABLE_STYLES[look.tableStyle].name}
          </Text>
          <Text style={{ fontFamily: MONO, color: C.fgMuted, fontSize: 13 }}>
            {CUP_COLORS[look.cupColor].name} cup
          </Text>
          {!editable && (
            <Text style={{ fontFamily: MONO, fontSize: 10, color: C.fgFaint, marginTop: 2 }}>{caption}</Text>
          )}
        </View>
      </View>

      {editable && (
        <>
          <View style={{ gap: 8 }}>
            <Label>Felt</Label>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {TABLE_STYLE_IDS.map((id) => {
                const selected = id === look.tableStyle;
                return (
                  <TouchableOpacity
                    key={id}
                    onPress={() => onChange({ tableStyle: id })}
                    accessibilityLabel={`${TABLE_STYLES[id].name} table`}
                    accessibilityState={{ selected }}
                    style={{
                      padding: 3, borderRadius: 18, borderWidth: 2,
                      borderColor: selected ? C.accent : "transparent",
                    }}
                  >
                    <TableFelt width={52} height={30} rail={4} tableStyle={id} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Label>Cup</Label>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {CUP_COLOR_IDS.map((id) => {
                const selected = id === look.cupColor;
                return (
                  <TouchableOpacity
                    key={id}
                    onPress={() => onChange({ cupColor: id })}
                    accessibilityLabel={`${CUP_COLORS[id].name} cup`}
                    accessibilityState={{ selected }}
                    style={{
                      width: 40, height: 40, borderRadius: 10,
                      alignItems: "center", justifyContent: "center",
                      backgroundColor: C.surface2, borderWidth: 2,
                      borderColor: selected ? C.accent : C.borderSoft,
                    }}
                  >
                    <CupArt tint={CUP_COLORS[id].tint} scale={0.38} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </>
      )}
    </View>
  );
}
