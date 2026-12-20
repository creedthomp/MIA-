import { useId } from "react";
import { useWindowDimensions } from "react-native";
import Svg, { Defs, G, Path, Pattern, RadialGradient, Rect, Stop } from "react-native-svg";
import { FOLK_GLYPHS } from "./folkGlyphs";

import { COLORS, colorScheme } from "@/theme";

const C = COLORS;
const TILE = 132;
const GLYPH = 20;

// Glyph spots within one wallpaper tile — offset rows so the repeat
// doesn't read as a grid
const SPOTS = [
  { x: 10, y: 14, r: 0 },
  { x: 76, y: 6, r: 12 },
  { x: 42, y: 52, r: -8 },
  { x: 104, y: 60, r: 0 },
  { x: 14, y: 94, r: 6 },
  { x: 78, y: 104, r: -14 },
];

// The room around the table: folk-glyph wallpaper fading into dark corners
export function RoomBackdrop() {
  const { width, height } = useWindowDimensions();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const inks = [C.accent, C.secondary, C.warn];

  return (
    <Svg width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
      <Defs>
        <Pattern id={`wall${uid}`} width={TILE} height={TILE} patternUnits="userSpaceOnUse">
          {SPOTS.map((s, i) => (
            <G
              key={i}
              transform={`translate(${s.x} ${s.y}) rotate(${s.r} ${GLYPH / 2} ${GLYPH / 2}) scale(${GLYPH / 24})`}
            >
              <Path
                d={FOLK_GLYPHS[i % FOLK_GLYPHS.length]}
                fill="none"
                stroke={inks[i % inks.length]}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </G>
          ))}
        </Pattern>
        <RadialGradient id={`vignette${uid}`} cx="0.5" cy="0.4" rx="0.75" ry="0.65">
          <Stop offset="0.35" stopColor={C.shadow} stopOpacity={0} />
          <Stop offset="1" stopColor={C.shadow} stopOpacity={colorScheme() === "light" ? 0.18 : 0.6} />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#wall${uid})`} opacity={0.07} />
      <Rect width={width} height={height} fill={`url(#vignette${uid})`} />
    </Svg>
  );
}
