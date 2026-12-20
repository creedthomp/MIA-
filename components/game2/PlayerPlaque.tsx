import { useEffect } from "react";
import { View, Text } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  withRepeat,
  Easing,
} from "react-native-reanimated";
import { PlayerCharacter } from "./PlayerCharacter";
import type { AvatarTint } from "@/utils/avatar";

import { COLORS, FONT, avatarColor } from "@/theme";

const MONO = FONT.brand;
const C = COLORS;

export const PLAQUE_W = 78;
// Rectangular portrait frame (poker-app style) — the character lives INSIDE
// this rect, so it can never spill onto the felt.
const PORTRAIT_W = 54;
const PORTRAIT_H = 58;
const RADIUS = 12;

export interface TablePlayer {
  id: string;
  name: string;
  lives: number;
  isActive: boolean;
  characterId?: string; // SkullId from the player's avatar; undefined → filler bust
  tint?: AvatarTint;    // avatar tint key; defaults to mono
}

interface PlayerPlaqueProps {
  player: TablePlayer;
  isCurrent: boolean;
  isMe: boolean;
  x: number; // portrait center
  y: number;
  flashing: boolean;
  callText: string | null; // declaration chip above the portrait
}

export function PlayerPlaque({
  player,
  isCurrent,
  isMe,
  x,
  y,
  flashing,
  callText,
}: PlayerPlaqueProps) {
  const flashOpacity = useSharedValue(0);
  const ringPulse = useSharedValue(0);
  const chipIn = useSharedValue(0);

  useEffect(() => {
    if (flashing) {
      flashOpacity.value = withSequence(
        withTiming(1, { duration: 80 }),
        withTiming(1, { duration: 220 }),
        withTiming(0, { duration: 420 }),
      );
    }
  }, [flashing]);

  useEffect(() => {
    if (isCurrent) {
      ringPulse.value = withRepeat(
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );
    } else {
      ringPulse.value = withTiming(0, { duration: 250 });
    }
  }, [isCurrent]);

  useEffect(() => {
    if (callText) {
      chipIn.value = withSpring(1, { damping: 13, stiffness: 180 });
    } else {
      chipIn.value = withTiming(0, { duration: 200 });
    }
  }, [callText]);

  const flashStyle = useAnimatedStyle(() => ({ opacity: flashOpacity.value }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: 0.3 + 0.7 * ringPulse.value }));
  const chipStyle = useAnimatedStyle(() => ({
    opacity: chipIn.value,
    transform: [{ translateY: 6 * (1 - chipIn.value) }, { scale: 0.85 + 0.15 * chipIn.value }],
  }));

  const tint = avatarColor(player.tint ?? "mono");

  return (
    <View
      style={{
        position: "absolute",
        left: x - PLAQUE_W / 2,
        top: y - PORTRAIT_H / 2,
        width: PLAQUE_W,
        alignItems: "center",
        zIndex: 20,
      }}
      pointerEvents="none"
    >
      {/* Declaration chip */}
      <Animated.View
        style={[
          chipStyle,
          {
            position: "absolute",
            top: -36,
            backgroundColor: C.card,
            borderWidth: 1.5,
            borderColor: C.accent,
            borderRadius: 9,
            paddingHorizontal: 10,
            paddingVertical: 4,
            zIndex: 2,
          },
        ]}
      >
        <Text style={{ fontFamily: MONO, fontSize: 15, fontWeight: "700", color: C.fg }}>
          {callText ?? ""}
        </Text>
      </Animated.View>

      {/* Turn ring — rectangular, hugs the portrait */}
      {isCurrent && (
        <Animated.View
          style={[
            ringStyle,
            {
              position: "absolute",
              top: -5,
              width: PORTRAIT_W + 10,
              height: PORTRAIT_H + 10,
              borderRadius: RADIUS + 5,
              borderWidth: 2,
              borderColor: C.feltAccent,
            },
          ]}
        />
      )}

      {/* Portrait frame — character clipped inside */}
      <View
        style={{
          width: PORTRAIT_W,
          height: PORTRAIT_H,
          borderRadius: RADIUS,
          backgroundColor: isCurrent ? C.accentTint : C.card,
          borderWidth: 1.5,
          borderColor: isCurrent ? C.feltAccent : isMe ? C.fgFaint : C.edge,
          alignItems: "center",
          justifyContent: "flex-end",
          overflow: "hidden",
          shadowColor: isCurrent ? C.feltAccent : C.shadow,
          shadowOffset: { width: 0, height: isCurrent ? 0 : 3 },
          shadowOpacity: isCurrent ? 0.55 : 0.45,
          shadowRadius: isCurrent ? 10 : 5,
          elevation: isCurrent ? 9 : 4,
        }}
      >
        <View style={{ opacity: player.isActive ? 1 : 0.3 }}>
          <PlayerCharacter
            seed={player.id}
            characterId={player.characterId}
            tint={tint}
            width={PORTRAIT_W - 6}
            height={PORTRAIT_H - 8}
          />
        </View>
        {/* Life-lost flash */}
        <Animated.View
          style={[
            flashStyle,
            {
              position: "absolute",
              top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: C.danger,
              borderRadius: RADIUS - 1,
            },
          ]}
        />
      </View>

      {/* Knocked out — stamped across the portrait */}
      {!player.isActive && (
        <View
          style={{
            position: "absolute",
            top: PORTRAIT_H / 2 - 11,
            borderWidth: 2,
            borderColor: C.danger,
            borderRadius: 5,
            backgroundColor: C.bg,
            paddingHorizontal: 7,
            paddingVertical: 1,
            transform: [{ rotate: "-14deg" }],
          }}
        >
          <Text style={{ fontFamily: MONO, fontSize: 13, fontWeight: "700", letterSpacing: 2, color: C.danger }}>
            OUT
          </Text>
        </View>
      )}

      {/* Name — on a dark chip, since a seat's label can sit over the felt
          or over the room's wall (light in Classic) */}
      <Text
        style={{
          fontFamily: MONO,
          fontSize: 10,
          letterSpacing: 0.5,
          color: !player.isActive ? C.onFeltFaint : isMe ? C.onFelt : C.onFeltMuted,
          fontWeight: isMe ? "700" : "400",
          textDecorationLine: player.isActive ? "none" : "line-through",
          marginTop: 5,
          maxWidth: PLAQUE_W,
          backgroundColor: C.rail,
          borderRadius: 5,
          paddingHorizontal: 5,
          paddingVertical: 1,
          overflow: "hidden",
        }}
        numberOfLines={1}
      >
        {isMe ? "YOU" : player.name.toUpperCase()}
      </Text>

      {/* Life segments */}
      {player.isActive ? (
        <View style={{ flexDirection: "row", gap: 2.5, marginTop: 4 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <View
              key={i}
              style={{
                width: 9,
                height: 3.5,
                borderRadius: 2,
                backgroundColor: i < player.lives ? C.danger : C.feltSeat,
              }}
            />
          ))}
        </View>
      ) : (
        <Text style={{ fontFamily: MONO, fontSize: 8, letterSpacing: 2, color: C.danger, marginTop: 4, fontWeight: "700" }}>
          ELIMINATED
        </Text>
      )}
    </View>
  );
}
