import { View, useWindowDimensions } from "react-native";
import { NeonSign } from "./NeonSign";
import { NEON_STYLE, fitSign } from "./signText";
import { pickTableLine } from "./tableLines";

import { NEON_SIGNS, neonCore } from "@/theme";

const MAX_W = 420;
const MAX_H = 110;

// Phones have no room beside the table, so one neon sign fills the gap under
// it instead. Its quote and color are picked from `seed` (the room id), so the
// whole table sees the same sign and every game gets a new one.
export function TableTagline({ seed }: { seed: string }) {
  const { width } = useWindowDimensions();
  const { line, colorIndex } = pickTableLine(seed);
  const color = NEON_SIGNS[colorIndex % NEON_SIGNS.length];
  const fit = fitSign(line, Math.min(width - 40, MAX_W), MAX_H, NEON_STYLE);

  if (!fit) return null;
  return (
    <View style={{ alignItems: "center" }} pointerEvents="none">
      <NeonSign fit={fit} ink={color.glow} core={neonCore(color)} rotate={-2} flicker />
    </View>
  );
}
