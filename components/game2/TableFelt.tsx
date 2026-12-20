import { useId } from "react";
import Svg, { Defs, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop, Text as SvgText, TextPath } from "react-native-svg";
import type { TableStyleId } from "@/utils/tableLook";

import { FONT, TABLE_STYLES } from "@/theme";

interface TableFeltProps {
  width: number;   // outer size, rail included
  height: number;
  rail: number;    // rail thickness
  tableStyle: TableStyleId;
  rings?: number[]; // racetrack lines, as insets from the felt edge
  print?: { top: string; bottom: string; inset: number }; // slogans along the band at `inset`
}

// Stadium table: padded rail around lamp-lit felt with a fine cloth grain
export function TableFelt({ width, height, rail, tableStyle, rings = [], print }: TableFeltProps) {
  const t = TABLE_STYLES[tableStyle];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const feltW = width - rail * 2;
  const feltH = height - rail * 2;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={`rail${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={t.railHi} />
          <Stop offset="0.45" stopColor={t.rail} />
          <Stop offset="1" stopColor={t.rail} />
        </LinearGradient>
        <RadialGradient id={`felt${uid}`} cx="0.5" cy="0.45" rx="0.62" ry="0.62" fx="0.5" fy="0.42">
          <Stop offset="0" stopColor={t.feltHi} />
          <Stop offset="0.55" stopColor={t.felt} />
          <Stop offset="1" stopColor={t.feltLo} />
        </RadialGradient>
        <Pattern id={`grain${uid}`} width={4} height={4} patternUnits="userSpaceOnUse">
          <Rect x={0} y={0} width={1} height={1} fill="#fff" fillOpacity={0.035} />
          <Rect x={2} y={1} width={1} height={1} fill="#000" fillOpacity={0.08} />
          <Rect x={1} y={3} width={1} height={1} fill="#fff" fillOpacity={0.025} />
          <Rect x={3} y={2} width={1} height={1} fill="#000" fillOpacity={0.06} />
        </Pattern>
      </Defs>

      {/* Rail */}
      <Rect
        x={0.5} y={0.5} width={width - 1} height={height - 1} rx={(height - 1) / 2}
        fill={`url(#rail${uid})`} stroke={t.railEdge} strokeWidth={1}
      />

      {/* Felt + grain */}
      <Rect x={rail} y={rail} width={feltW} height={feltH} rx={feltH / 2} fill={`url(#felt${uid})`} />
      <Rect x={rail} y={rail} width={feltW} height={feltH} rx={feltH / 2} fill={`url(#grain${uid})`} />

      {/* Seam — the rail's shadow falling onto the felt */}
      <Rect
        x={rail} y={rail} width={feltW} height={feltH} rx={feltH / 2}
        fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={5}
      />

      {/* Slogans printed along the racetrack band, reading left → right */}
      {print && (() => {
        // Size the type so the longer slogan fits the straight run plus a
        // little of each curve (≈ 0.97em per spaced-out cap)
        const r0 = feltH / 2 - print.inset;
        const runLen = feltW - print.inset * 2 - r0 * 2 + r0 * 1.4;
        const chars = Math.max(print.top.length, print.bottom.length);
        const fs = Math.max(7, Math.min(13, runLen / (chars * 0.97)));
        const arc = (inset: number, sweep: 0 | 1) => {
          const r = feltH / 2 - inset;
          const x0 = rail + inset;
          const x1 = rail + feltW - inset;
          const cy = rail + feltH / 2;
          const yEdge = sweep ? cy - r : cy + r;
          return `M${x0},${cy} A${r},${r} 0 0 ${sweep} ${x0 + r},${yEdge} H${x1 - r} A${r},${r} 0 0 ${sweep} ${x1},${cy}`;
        };
        // Glyphs sit on the outer side of the top path and the inner side of
        // the bottom one, so offset each baseline by half the type size
        return (
          <>
            <Path id={`printTop${uid}`} d={arc(print.inset + fs / 2, 1)} fill="none" />
            <Path id={`printBottom${uid}`} d={arc(print.inset - fs / 2, 0)} fill="none" />
            {([["Top", print.top], ["Bottom", print.bottom]] as const).map(([side, text]) => (
              <SvgText
                key={side}
                fill={t.print}
                fontFamily={FONT.brand}
                fontSize={fs}
                fontWeight="700"
                letterSpacing={fs * 0.35}
                textAnchor="middle"
              >
                <TextPath href={`#print${side}${uid}`} startOffset="50%">
                  {text}
                </TextPath>
              </SvgText>
            ))}
          </>
        );
      })()}

      {rings.map((inset) => (
        <Rect
          key={inset}
          x={rail + inset} y={rail + inset}
          width={feltW - inset * 2} height={feltH - inset * 2} rx={(feltH - inset * 2) / 2}
          fill="none" stroke={t.ring} strokeWidth={1}
        />
      ))}
    </Svg>
  );
}
