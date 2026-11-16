import { useId, useMemo } from "react";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

export const CUP_ART_W = 68;
export const CUP_ART_H = 74;

// Shade the cup tint: f < 1 darkens toward black, f > 1 lightens toward white
// (so bright tints like amber don't blow out to neon)
function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1));
  return `#${((c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, "0")}`;
}

// Inverted cup (mouth down): base cap → stepped body → lip highlight → rim.
// Tones step up gently toward the rim so the bands read as one object.
const BANDS: { w: number; h: number; tone: number; rTop?: number; rBottom?: number; ledge?: boolean }[] = [
  { w: 40, h: 10, tone: 0.9, rTop: 6 },
  { w: 46, h: 12, tone: 0.95, ledge: true },
  { w: 52, h: 13, tone: 1.0, ledge: true },
  { w: 57, h: 13, tone: 1.04, ledge: true },
  { w: 61, h: 13, tone: 1.08, ledge: true },
  { w: 66, h: 3, tone: 1.3 },
  { w: 68, h: 10, tone: 1.12, rBottom: 5 },
];

function bandPath(x: number, y: number, w: number, h: number, rt = 0, rb = 0): string {
  return (
    `M${x + rt},${y} H${x + w - rt} Q${x + w},${y} ${x + w},${y + rt} ` +
    `V${y + h - rb} Q${x + w},${y + h} ${x + w - rb},${y + h} ` +
    `H${x + rb} Q${x},${y + h} ${x},${y + h - rb} V${y + rt} Q${x},${y} ${x + rt},${y} Z`
  );
}

// Stacked-band cup with one shared cylindrical sheen across every band
export function CupArt({ tint, scale = 1 }: { tint: string; scale?: number }) {
  const sheenId = `cupSheen${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const bands = useMemo(() => {
    let y = 0;
    return BANDS.map((b) => {
      const x = (CUP_ART_W - b.w) / 2;
      const band = { ...b, x, y, d: bandPath(x, y, b.w, b.h, b.rTop, b.rBottom), fill: shade(tint, b.tone) };
      y += b.h;
      return band;
    });
  }, [tint]);

  return (
    <Svg width={CUP_ART_W * scale} height={CUP_ART_H * scale} viewBox={`0 0 ${CUP_ART_W} ${CUP_ART_H}`}>
      <Defs>
        <LinearGradient id={sheenId} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#000" stopOpacity={0.4} />
          <Stop offset="0.18" stopColor="#fff" stopOpacity={0.08} />
          <Stop offset="0.32" stopColor="#fff" stopOpacity={0.26} />
          <Stop offset="0.46" stopColor="#fff" stopOpacity={0.04} />
          <Stop offset="0.76" stopColor="#000" stopOpacity={0.12} />
          <Stop offset="1" stopColor="#000" stopOpacity={0.46} />
        </LinearGradient>
      </Defs>
      {bands.map((b, i) => (
        <Path key={`b${i}`} d={b.d} fill={b.fill} />
      ))}
      {bands.map((b, i) => (
        <Path key={`s${i}`} d={b.d} fill={`url(#${sheenId})`} />
      ))}
      {/* Ledges — a hairline of light where each wider band steps out */}
      {bands.map((b, i) =>
        b.ledge ? <Rect key={`l${i}`} x={b.x + 1} y={b.y} width={b.w - 2} height={1} fill="#fff" fillOpacity={0.12} /> : null
      )}
    </Svg>
  );
}
