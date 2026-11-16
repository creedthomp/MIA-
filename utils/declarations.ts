import type { Declaration } from "@/types/game";
import { getRank } from "./rollHierarchy";

// All valid declarations in ascending rank order
export const ALL_DECLARATIONS: Declaration[] = [
  31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64, 65, 11, 22, 33, 44, 55,
  66, 21,
];

// Every claim must meet or beat the last one — so MiA! can follow MiA!
// (the chain runs until someone challenges)
export function validDeclarationsAbove(
  current: Declaration | null,
): Declaration[] {
  if (current == null) return ALL_DECLARATIONS;
  return ALL_DECLARATIONS.filter((d) => getRank(d) >= getRank(current));
}

export function isValidDeclaration(
  d: Declaration,
  current: Declaration | null,
): boolean {
  return validDeclarationsAbove(current).includes(d);
}

export function formatDeclaration(d: Declaration): string {
  if (d === 21) return "MiA! (21)";
  return String(d);
}
