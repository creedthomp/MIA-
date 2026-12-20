import { useEffect } from "react";
import { View, Text, Pressable } from "react-native";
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
const C = COLORS;

export const CUP_W = CUP_ART_W;
export const CUP_AREA_H = 118;
// Just enough to clear the dice (their top sits ~14px above the resting mouth)
const LIFT_DISTANCE = 42;
// Room above the resting cup for it to lift into. It's part of this view so a
// lifted cup is still inside its tap area (touches outside a parent's bounds
// don't land on native); GameTable2 shifts the view up by this much.
export const CUP_HEADROOM = LIFT_DISTANCE;

const DICE_SIZE = 32;
const MOUTH_Y = CUP_HEADROOM + 8 + CUP_ART_H; // where the cup's mouth meets the felt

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
    opacity: Math.max(0, Math.min(1, (-liftY.value / LIFT_DISTANCE - 0.3) / 0.5)),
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
    <View
      style={{ width: CUP_W + 20, height: CUP_HEADROOM + CUP_AREA_H, alignItems: "center" }}
      pointerEvents={interactive ? "auto" : "none"}
    >
      {/* Tap anywhere on the cup or the dice to peek / cover */}
      {interactive && (
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={peeking ? "Cover your dice" : "Peek at your dice"}
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 5 }}
        />
      )}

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
              backgroundColor: C.feltAccent,
              opacity: 0.1,
            }}
          />
          <View
            style={{
              position: "absolute",
              top: MOUTH_Y - 6,
              width: 86,
              height: 18,
              borderRadius: 43,
              backgroundColor: C.feltAccent,
              opacity: 0.16,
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
            backgroundColor: C.groundShadow,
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
      <Animated.View style={[cupStyle, { position: "absolute", top: CUP_HEADROOM + 8 }]}>
        <CupArt tint={tint} />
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
            color: peeking ? C.onFeltFaint : C.feltAccent,
            fontWeight: "600",
          }}
        >
          {peeking ? "tap to cover" : "tap to peek"}
        </Text>
      )}
      {isRolling && (
        <Text style={{ position: "absolute", bottom: 0, fontFamily: MONO, fontSize: 9, letterSpacing: 1, color: C.onFeltFaint }}>
          rolling…
        </Text>
      )}
    </View>
  );
}
