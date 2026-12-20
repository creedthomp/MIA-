import Svg, { Path } from "react-native-svg";
import { SKULLS, type SkullId } from "@/assets/characters/skulls";

interface SkullAvatarProps {
  skull: SkullId;
  size: number;   // rendered square, in px
  color: string;  // tint — the art is a single monochrome shape
}

// One skull from the sheet, scaled to `size` and filled with `color`.
// Vector, so it stays crisp from a 24px list row up to a full-screen picker.
export function SkullAvatar({ skull, size, color }: SkullAvatarProps) {
  const art = SKULLS[skull];
  return (
    <Svg width={size} height={size} viewBox={art.viewBox}>
      <Path d={art.d} fill={color} fillRule="evenodd" />
    </Svg>
  );
}
