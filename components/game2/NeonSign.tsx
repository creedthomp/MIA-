import { useEffect, useId } from "react";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";
import { NEON_STYLE, type SignFit } from "./signText";

import { FONT } from "@/theme";

const MONO = FONT.brand;
const GLOW = 26; // room for the wash the tube throws on the wall
const BASE_OPACITY = 0.62; // background, not signage — never louder than the table
const FLICKER_EVERY = 6500;

interface NeonSignProps {
  fit: SignFit;
  ink: string; // glow color (a brand color)
  core: string; // near-white tube core
  rotate: number; // degrees
  flicker?: boolean;
}

// A neon tube sign on the wall. Glow is faked with stacked strokes (no blur
// filters), and the occasional stutter is one opacity value on the UI thread.
export function NeonSign({ fit, ink, core, rotate, flicker = false }: NeonSignProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const reduceMotion = useReducedMotion();
  const power = useSharedValue(1);

  useEffect(() => {
    if (!flicker || reduceMotion) return;
    power.value = withRepeat(
      withSequence(
        withDelay(FLICKER_EVERY, withTiming(0.35, { duration: 50 })),
        withTiming(1, { duration: 70 }),
        withTiming(0.5, { duration: 40 }),
        withTiming(1, { duration: 180 }),
      ),
      -1,
    );
    return () => cancelAnimation(power);
  }, [flicker, reduceMotion]);

  const powerStyle = useAnimatedStyle(() => ({ opacity: BASE_OPACITY * power.value }));

  const { lines, font, w, h } = fit;
  const svgW = w + GLOW * 2;
  const svgH = h + GLOW * 2;
  const lineH = font * NEON_STYLE.lead;

  return (
    <Animated.View
      style={[{ transform: [{ rotate: `${rotate}deg` }] }, powerStyle]}
      pointerEvents="none"
    >
      <Svg width={svgW} height={svgH}>
        <Defs>
          <RadialGradient id={`wash${uid}`} cx="0.5" cy="0.5" rx="0.5" ry="0.5">
            <Stop offset="0" stopColor={ink} stopOpacity={0.2} />
            <Stop offset="1" stopColor={ink} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={svgW / 2} cy={svgH / 2} rx={svgW / 2} ry={svgH / 2} fill={`url(#wash${uid})`} />

        {/* Tube frame — halo, glow, core */}
        <Rect x={GLOW} y={GLOW} width={w} height={h} rx={10} fill="none" stroke={ink} strokeWidth={7} strokeOpacity={0.1} />
        <Rect x={GLOW} y={GLOW} width={w} height={h} rx={10} fill="none" stroke={ink} strokeWidth={3} strokeOpacity={0.35} />
        <Rect x={GLOW} y={GLOW} width={w} height={h} rx={10} fill="none" stroke={core} strokeWidth={1.2} strokeOpacity={0.85} />

        {lines.map((line, i) => {
          const y = GLOW + NEON_STYLE.padY + lineH * (i + 0.5) + font * 0.36;
          const text = { x: svgW / 2, y, textAnchor: "middle" as const, fontFamily: MONO, fontSize: font, fontStyle: "italic" as const };
          return [
            <SvgText key={`g${i}`} {...text} fill="none" stroke={ink} strokeWidth={font * 0.28} strokeOpacity={0.25} strokeLinejoin="round">
              {line}
            </SvgText>,
            <SvgText key={`c${i}`} {...text} fill={core}>
              {line}
            </SvgText>,
          ];
        })}
      </Svg>
    </Animated.View>
  );
}
