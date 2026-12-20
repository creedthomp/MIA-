import { View } from "react-native";
import { NeonSign } from "./NeonSign";
import { NEON_SIDE_STYLE, fitSign } from "./signText";
import { pickTableLine } from "./tableLines";

import { NEON_SIGNS, neonCore } from "@/theme";

const GLOW_ROOM = 60; // NeonSign's 26px wash each side, plus room for the tilt
const MAX_H = 240;

interface TableSideSignProps {
  seed: string;
  column: number; // free width beside the table
  centerY: number;
}

// One neon sign on the wall to the left of the table. Its quote and color
// come from `seed` (the room id), so the whole table sees the same sign.
export function TableSideSign({ seed, column, centerY }: TableSideSignProps) {
  const { line, colorIndex } = pickTableLine(seed);
  const fit = fitSign(line, column - GLOW_ROOM, MAX_H, NEON_SIDE_STYLE);
  if (!fit) return null;
  const color = NEON_SIGNS[colorIndex % NEON_SIGNS.length];
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        top: centerY,
        width: column,
        alignItems: "center",
        transform: [{ translateY: -(fit.h / 2 + 26) }],
      }}
    >
      <NeonSign fit={fit} ink={color.glow} core={neonCore(color)} rotate={-2} flicker />
    </View>
  );
}
