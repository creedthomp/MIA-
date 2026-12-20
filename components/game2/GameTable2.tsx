import { useEffect } from "react";
import { View, Text, Image, useWindowDimensions } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  withDelay,
  Easing,
} from "react-native-reanimated";
import { DiceCup, CUP_W, CUP_HEADROOM } from "./DiceCup";
import { CUP_ART_H } from "./CupArt";
import { Die } from "./Die";
import { TableFelt } from "./TableFelt";
import { TableSideSign } from "./TableSideSign";
import { RAIL, sideColumnWidth, tableRx } from "./tableGeometry";
import { PlayerPlaque, type TablePlayer } from "./PlayerPlaque";
import { EmoteBubble } from "@/components/game/EmoteBubble";
import { formatDeclaration } from "@/utils/declarations";
import type { Declaration, Roll, DieValue } from "@/types/game";
import type { EmoteId } from "@/types/realtimeEvents";
import { DEFAULT_TABLE_LOOK, type TableStyleId } from "@/utils/tableLook";

import { COLORS, FONT, TABLE_STYLES } from "@/theme";

const MONO = FONT.brand;
const DISPLAY = FONT.display;
const C = COLORS;

const REVEAL_DIE = 32;
const LAMP_SPILL = 120; // how far the lamp's glow reaches past the rail
const LOGO_ASPECT = 442 / 754; // assets/mia-logo-mark.png
// The call printed in the table center
const CALL_W = 140;
const CALL_H = 54;
// The cup's top edge sits this far above its pad (cupStyle + DiceCup layout)
const CUP_TOP_FROM_PAD = 78;
const CENTER_GAP = 4;

interface GameTable2Props {
  players: TablePlayer[]; // in turn order
  myId: string;
  currentId: string | null;
  prevId: string | null; // last declarer — shows the call chip
  callValue: Declaration | null;
  flashId: string | null;
  myRoll: Roll | null;
  peeking: boolean;
  isRolling: boolean;
  onTogglePeek: () => void;
  cupInteractive: boolean;
  revealRoll: Roll | null;
  cupTint?: string;
  tableStyle?: TableStyleId;
  signSeed?: string; // room id — lights the neon sign beside the table, given room
  emotes?: Record<string, { emote: EmoteId; key: number }>; // active emote bubble per player id
}

export function GameTable2({
  players,
  myId,
  currentId,
  prevId,
  callValue,
  flashId,
  myRoll,
  peeking,
  isRolling,
  onTogglePeek,
  cupInteractive,
  revealRoll,
  cupTint,
  tableStyle = DEFAULT_TABLE_LOOK.tableStyle,
  signSeed,
  emotes,
}: GameTable2Props) {
  const { width, height } = useWindowDimensions();

  // Stadium-shaped table: Rx/Ry are the horizontal/vertical semi-axes.
  // Ry keeps enough headroom that a cup on the far pad clears the top seat;
  // Rx stretches toward the screen edges for the oval look.
  const Rx = tableRx(width);
  const Ry = Math.max(100, Math.min(height * 0.26, Rx * 0.78, 190));
  const cx = width / 2;
  const sideColumn = sideColumnWidth(width);
  const cy = Ry + 124;
  const TABLE_H = 2 * Ry + 248;
  const logoW = Math.min(170, Ry * 1.1);

  const n = players.length;
  // Me at the bottom; a spectator anchors on a fixed player instead (the turn
  // order rotates each round, so its first seat would spin the table)
  const anchorId = players.some((p) => p.id === myId)
    ? myId
    : players.reduce((min, p) => (p.id < min ? p.id : min), players[0]?.id ?? "");
  const myIdx = Math.max(0, players.findIndex((p) => p.id === anchorId));

  // Seat angles — me at the bottom, others clockwise by turn order.
  // Side and bottom seats hug the rail (poker-app style); only the top
  // seat sits fully outside, since the cup's body reaches up toward it.
  const seatMap: Record<string, { x: number; y: number; angle: number }> = {};
  players.forEach((p, i) => {
    const rotated = (i - myIdx + n) % n;
    const angle = Math.PI / 2 + (2 * Math.PI * rotated) / n;
    const sin = Math.sin(angle);
    seatMap[p.id] = {
      x: cx + (Rx - 2) * Math.cos(angle),
      y: cy + (Ry + (sin > 0 ? 24 : 64)) * sin,
      angle,
    };
  });

  // Cup pads — pulled close to each seat (fixed max distance so big tables
  // don't strand the cup mid-felt) but always fully on the felt
  function padFor(angle: number) {
    const sin = Math.sin(angle);
    const px = Math.max(Rx * 0.56, Rx - 90);
    const py = sin > 0 ? Math.max(Ry * 0.56, Ry - 52) : Ry * 0.56;
    return {
      x: cx + px * Math.cos(angle),
      y: cy + py * sin,
    };
  }

  const currentSeat = seatMap[currentId ?? ""] ?? null;
  const pad = currentSeat ? padFor(currentSeat.angle) : { x: cx, y: cy };

  // Top of a block centered on the felt (logo, call), pushed clear of
  // the cup when the cup's pad overlaps the center — e.g. your own pad on a
  // phone — but kept on the felt
  function clearOfCup(blockW: number, blockH: number): number {
    const top = cy - blockH / 2;
    if (!currentSeat || Math.abs(pad.x - cx) >= (CUP_W + blockW) / 2) return top;
    const cupTop = pad.y - CUP_TOP_FROM_PAD;
    const cupBottom = cupTop + CUP_ART_H;
    if (top + blockH <= cupTop || top >= cupBottom) return top;
    return pad.y >= cy
      ? Math.max(cy - Ry + 6, cupTop - CENTER_GAP - blockH)
      : Math.min(cy + Ry - 6 - blockH, cupBottom + CENTER_GAP);
  }
  const logoH = logoW * LOGO_ASPECT;
  const logoTop = clearOfCup(logoW, logoH);
  const callTop = clearOfCup(CALL_W, CALL_H);

  // Cup travel
  const cupX = useSharedValue(cx);
  const cupY = useSharedValue(cy);

  useEffect(() => {
    cupX.value = withSpring(pad.x, { damping: 24, stiffness: 50 });
    cupY.value = withSpring(pad.y, { damping: 24, stiffness: 50 });
  }, [currentId, width, height]);

  // Reveal — cup lifts, carries toward the table center, sets down
  const revealLift = useSharedValue(0);
  const revealShiftX = useSharedValue(0);
  const revealShiftY = useSharedValue(0);
  const revealDiceOpacity = useSharedValue(0);
  const revealDiceScale = useSharedValue(0.8);

  const revealActive = revealRoll != null;

  useEffect(() => {
    if (revealActive) {
      // Direction from the pad toward the table center
      const dx = cx - pad.x;
      const dy = cy - pad.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const carry = Ry * 0.52;

      revealLift.value = withSequence(
        withTiming(-100, { duration: 400, easing: Easing.out(Easing.cubic) }),
        withDelay(340, withSpring(0, { damping: 13, stiffness: 130 })),
      );
      revealShiftX.value = withDelay(
        360,
        withTiming((dx / len) * carry, { duration: 430, easing: Easing.inOut(Easing.cubic) }),
      );
      revealShiftY.value = withDelay(
        360,
        withTiming((dy / len) * carry, { duration: 430, easing: Easing.inOut(Easing.cubic) }),
      );
      revealDiceOpacity.value = withDelay(320, withTiming(1, { duration: 260 }));
      revealDiceScale.value = withDelay(320, withSpring(1, { damping: 12, stiffness: 160 }));
    } else {
      revealLift.value = withTiming(0, { duration: 200 });
      revealShiftX.value = withTiming(0, { duration: 200 });
      revealShiftY.value = withTiming(0, { duration: 200 });
      revealDiceOpacity.value = withTiming(0, { duration: 150 });
      revealDiceScale.value = 0.8;
    }
  }, [revealActive]);

  const cupStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: cupX.value - (CUP_W + 20) / 2,
    top: cupY.value - 86 - CUP_HEADROOM,
    zIndex: 15,
    transform: [
      { translateY: revealLift.value + revealShiftY.value },
      { translateX: revealShiftX.value },
    ],
  }));

  const revealDiceStyle = useAnimatedStyle(() => ({
    opacity: revealDiceOpacity.value,
    transform: [{ scale: revealDiceScale.value }],
  }));

  const isMyTurn = currentId === myId;

  return (
    <View style={{ width, height: TABLE_H }}>
      {/* Neon sign on the wall, left of the table */}
      {signSeed != null && sideColumn > 0 && (
        <TableSideSign seed={signSeed} column={sideColumn} centerY={cy} />
      )}

      {/* Lamp — a warm pool of light over the table */}
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, overflow: "hidden" }} pointerEvents="none">
        <Svg
          width={(Rx + LAMP_SPILL) * 2}
          height={(Ry + LAMP_SPILL) * 2}
          style={{ position: "absolute", left: cx - Rx - LAMP_SPILL, top: cy - Ry - LAMP_SPILL }}
          pointerEvents="none"
        >
          <Defs>
            <RadialGradient id="tableLamp" cx="0.5" cy="0.5" rx="0.5" ry="0.5">
              <Stop offset="0" stopColor={C.lamp} stopOpacity={0.11} />
              <Stop offset="0.6" stopColor={C.lamp} stopOpacity={0.04} />
              <Stop offset="1" stopColor={C.lamp} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#tableLamp)" />
        </Svg>
      </View>

      {/* Rail + felt (the View carries the drop shadow) */}
      <View
        style={{
          position: "absolute",
          left: cx - Rx - RAIL,
          top: cy - Ry - RAIL,
          borderRadius: Ry + RAIL,
          backgroundColor: TABLE_STYLES[tableStyle].rail,
          shadowColor: C.shadow,
          shadowOffset: { width: 0, height: 14 },
          shadowOpacity: 0.6,
          shadowRadius: 26,
          elevation: 16,
        }}
        pointerEvents="none"
      >
        <TableFelt
          width={(Rx + RAIL) * 2}
          height={(Ry + RAIL) * 2}
          rail={RAIL}
          tableStyle={tableStyle}
          rings={[Ry * 0.28, Ry * 0.55]}
          print={{ top: "THE DICE NEVER LIE", bottom: "TRUTH IS OPTIONAL", inset: Ry * 0.415 }}
        />
      </View>

      {/* Center of the felt: the MiA! logo on an open table; once a call is up,
          the call takes its place, printed into the cloth like the slogans
          (who made it shows on the chip over their seat) */}
      {callValue == null ? (
        <Image
          source={require("@/assets/mia-logo-mark.png")}
          style={{
            position: "absolute",
            left: cx - logoW / 2,
            top: logoTop,
            width: logoW,
            height: logoH,
            tintColor: C.onFelt,
            opacity: 0.9,
          }}
          resizeMode="contain"
        />
      ) : (
        <Text
          style={{
            position: "absolute",
            left: cx - CALL_W / 2,
            top: callTop,
            width: CALL_W,
            height: CALL_H,
            textAlign: "center",
            fontFamily: DISPLAY,
            fontSize: 48,
            lineHeight: CALL_H,
            fontWeight: "700",
            color: C.onFelt,
            opacity: 0.8,
            // pressed into the cloth rather than floating on it
            textShadowColor: C.shadow,
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 2,
            zIndex: 11,
          }}
          pointerEvents="none"
        >
          {formatDeclaration(callValue)}
        </Text>
      )}

      {/* Cup pad marker at the current player's spot */}
      {currentId && (
        <View
          style={{
            position: "absolute",
            left: pad.x - 42,
            top: pad.y - 42,
            width: 84,
            height: 84,
            borderRadius: 42,
            backgroundColor: C.groundShadow,
          }}
          pointerEvents="none"
        />
      )}

      {/* Revealed dice — left on the pad when the cup is pulled */}
      {revealRoll && (
        <Animated.View
          style={[
            revealDiceStyle,
            {
              position: "absolute",
              left: pad.x - (REVEAL_DIE * 2 + 6) / 2,
              top: pad.y - 18,
              flexDirection: "row",
              gap: 6,
              zIndex: 12,
            },
          ]}
          pointerEvents="none"
        >
          <Die value={revealRoll[0] as DieValue} size={REVEAL_DIE} />
          <Die value={revealRoll[1] as DieValue} size={REVEAL_DIE} />
        </Animated.View>
      )}

      {/* Cup */}
      <Animated.View style={cupStyle}>
        <DiceCup
          roll={isMyTurn ? myRoll : null}
          peeking={peeking}
          onToggle={onTogglePeek}
          isRolling={isRolling}
          interactive={cupInteractive && !revealActive}
          isMyTurn={isMyTurn && !revealActive}
          tint={cupTint}
        />
      </Animated.View>

      {/* Seats */}
      {players.map((p) => {
        const seat = seatMap[p.id];
        const speaking = p.id === prevId && callValue != null;
        return (
          <PlayerPlaque
            key={p.id}
            player={p}
            isCurrent={p.id === currentId}
            isMe={p.id === myId}
            x={seat.x}
            y={seat.y}
            flashing={p.id === flashId}
            callText={speaking ? formatDeclaration(callValue!) : null}
          />
        );
      })}

      {/* Emote bubbles — keyed so a repeat taunt re-pops */}
      {emotes &&
        players.map((p) => {
          const active = emotes[p.id];
          if (!active) return null;
          const seat = seatMap[p.id];
          return (
            <EmoteBubble
              key={`${p.id}-${active.key}`}
              emote={active.emote}
              anchorX={seat.x}
              anchorY={seat.y}
              onRight={seat.x > cx}
            />
          );
        })}
    </View>
  );
}
