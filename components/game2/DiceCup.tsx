import { useEffect } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withSequence,
  withRepeat,
  withTiming,
  cancelAnimation,
  Easing,
} from "react-native-reanimated";
import { Die } from "./Die";
import { CupArt, CUP_ART_W, CUP_ART_H } from "./CupArt";
import type { DieValue, Roll } from "@/types/game";

import { COLORS, CUP_COLORS, FONT } from "@/theme";

const MONO = FONT.brand;
const ACCENT = COLORS.accent;

export const CUP_W = CUP_ART_W;
export const CUP_AREA_H = 118;

const DICE_SIZE = 32;
const LIFT_DISTANCE = 96;
const MOUTH_Y = 8 + CUP_ART_H; // where the cup's mouth meets the felt

interface DiceCupProps {
  roll: Roll | null;
  peeking: boolean;
  onToggle: () => void;
  isRolling: boolean;
  interactive: boolean;
  isMyTurn: boolean;
  tint?: string;
}

export function DiceCup({
  roll,
  peeking,
  onToggle,
  isRolling,
  interactive,
  isMyTurn,
  tint = CUP_COLORS.black.tint,
}: DiceCupProps) {
  const liftY = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const shakeRot = useSharedValue(0);

  useEffect(() => {
    liftY.value = withSpring(peeking ? -LIFT_DISTANCE : 0, {
      damping: 15,
      stiffness: 130,
    });
  }, [peeking]);

  useEffect(() => {
    if (isRolling) {
      // Gentle swirl — small amplitude, slow, sine-eased
      shakeX.value = withRepeat(
        withSequence(
          withTiming(-4, { duration: 105, easing: Easing.inOut(Easing.sin) }),
          withTiming(4, { duration: 105, easing: Easing.inOut(Easing.sin) }),
          withTiming(-3, { duration: 95, easing: Easing.inOut(Easing.sin) }),
          withTiming(3, { duration: 95, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        true
      );
      shakeRot.value = withRepeat(
        withSequence(
          withTiming(-2.5, { duration: 150, easing: Easing.inOut(Easing.sin) }),
          withTiming(2.5, { duration: 150, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        true
      );
    } else {
      cancelAnimation(shakeX);
      cancelAnimation(shakeRot);
      shakeX.value = withSpring(0, { damping: 12, stiffness: 200 });
      shakeRot.value = withSpring(0, { damping: 12, stiffness: 200 });
    }
  }, [isRolling]);

  const cupStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: liftY.value },
      { translateX: shakeX.value },
      { rotate: `${shakeRot.value}deg` },
    ],
  }));

  const diceStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, (-liftY.value - 34) / 46)),
  }));

  // Ground shadow stays on the felt; softens as the cup lifts
  const groundStyle = useAnimatedStyle(() => {
    const t = Math.min(1, -liftY.value / LIFT_DISTANCE);
    return {
      opacity: 0.45 - 0.3 * t,
      transform: [{ scaleX: 1 - 0.25 * t }],
    };
  });

  const glowing = isMyTurn && !peeking && !isRolling;
  const showHint = interactive && roll != null && !isRolling;

  return (
    <View style={{ width: CUP_W + 20, height: CUP_AREA_H, alignItems: "center" }}>
      {/* Turn spotlight — soft accent pool on the felt */}
      {glowing && (
        <>
          <View
            style={{
              position: "absolute",
              top: MOUTH_Y - 10,
              width: 104,
              height: 26,
              borderRadius: 52,
              backgroundColor: "rgba(29,182,187,0.10)",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: MOUTH_Y - 6,
              width: 86,
              height: 18,
              borderRadius: 43,
              backgroundColor: "rgba(29,182,187,0.16)",
            }}
          />
        </>
      )}

      {/* Ground shadow */}
      <Animated.View
        style={[
          groundStyle,
          {
            position: "absolute",
            top: MOUTH_Y - 5,
            width: 76,
            height: 13,
            borderRadius: 38,
            backgroundColor: "rgba(0,0,0,0.45)",
          },
        ]}
      />

      {/* Dice — revealed when the cup lifts */}
      <Animated.View
        style={[
          diceStyle,
          {
            position: "absolute",
            bottom: 18,
            flexDirection: "row",
            gap: 6,
          },
        ]}
      >
        {roll ? (
          <>
            <Die value={roll[0] as DieValue} size={DICE_SIZE} />
            <Die value={roll[1] as DieValue} size={DICE_SIZE} />
          </>
        ) : null}
      </Animated.View>

      {/* Cup */}
      <Animated.View style={[cupStyle, { position: "absolute", top: 8 }]}>
        <TouchableOpacity
          onPress={interactive ? onToggle : undefined}
          disabled={!interactive}
          activeOpacity={interactive ? 0.85 : 1}
        >
          <CupArt tint={tint} />
        </TouchableOpacity>
      </Animated.View>

      {/* Hint */}
      {showHint && (
        <Text
          style={{
            position: "absolute",
            bottom: 0,
            fontFamily: MONO,
            fontSize: 9,
            letterSpacing: 1,
            textTransform: "uppercase",
            color: peeking ? "#6f6f6f" : ACCENT,
            fontWeight: "600",
          }}
        >
          {peeking ? "tap to cover" : "tap to peek"}
        </Text>
      )}
      {isRolling && (
        <Text style={{ position: "absolute", bottom: 0, fontFamily: MONO, fontSize: 9, letterSpacing: 1, color: "#6f6f6f" }}>
          rolling…
        </Text>
      )}
    </View>
  );
}
