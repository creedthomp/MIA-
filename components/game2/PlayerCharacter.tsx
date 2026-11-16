import { View } from "react-native";
import { SkullAvatar } from "@/components/SkullAvatar";
import { SKULLS, type SkullId } from "@/assets/characters/skulls";
import { avatarColor } from "@/theme";

// Seat art. `characterId` is a skull id from the sheet (see utils/avatar.ts
// for how a player gets one); anything else falls back to a filler silhouette
// so an unknown id never leaves a seat empty.

// Muted, slightly-varied filler colors so a table of silhouettes reads as
// distinct people rather than clones.
const FILLER_COLORS = ["#9aa0a8", "#8f958c", "#a09488", "#8b90a0", "#8aa098", "#a08b8b"];

function fillerColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return FILLER_COLORS[h % FILLER_COLORS.length];
}

// Head-and-shoulders silhouette that fills a portrait frame from the bottom.
function BustFiller({ w, h, color }: { w: number; h: number; color: string }) {
  const head = Math.round(w * 0.4);
  const shoulderW = Math.round(w * 0.8);
  const shoulderH = Math.round(h * 0.36);
  return (
    <View style={{ width: w, height: h, alignItems: "center", justifyContent: "flex-end" }}>
      <View style={{ width: head, height: head, borderRadius: head / 2, backgroundColor: color, marginBottom: Math.round(h * 0.05) }} />
      <View style={{ width: shoulderW, height: shoulderH, borderTopLeftRadius: shoulderW / 2, borderTopRightRadius: shoulderW / 2, backgroundColor: color, marginBottom: -2 }} />
    </View>
  );
}

function isSkullId(id: string | undefined): id is SkullId {
  return id != null && id in SKULLS;
}

interface PlayerCharacterProps {
  seed: string;          // the player's id — drives the filler variant
  characterId?: string;  // a SkullId renders that skull; otherwise the filler
  tint?: string;         // skull color; the mono neutral when unset
  width: number;         // portrait frame inner size
  height: number;
}

export function PlayerCharacter({ seed, characterId, tint, width, height }: PlayerCharacterProps) {
  if (isSkullId(characterId)) {
    const size = Math.min(width, height);
    return (
      <View style={{ width, height, alignItems: "center", justifyContent: "center" }}>
        <SkullAvatar skull={characterId} size={size} color={tint ?? avatarColor("mono")} />
      </View>
    );
  }
  return <BustFiller w={width} h={height} color={fillerColor(seed)} />;
}
