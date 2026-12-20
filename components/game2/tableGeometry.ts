// Table layout math shared by the table and what sits around it.

export const RAIL = 14;

// How far past the table's horizontal radius a side seat reaches
const SEAT_OVERHANG = 43;
// Narrower than this and a side sign can't hold its words at a legible size
const MIN_SIDE_COLUMN = 160;

// Horizontal semi-axis: stretches toward the screen edges, up to a cap
export function tableRx(width: number): number {
  return Math.max(120, Math.min(width / 2 - 40, 300));
}

// Free width beside the table on each side; 0 when a sign wouldn't fit there
export function sideColumnWidth(width: number): number {
  const column = width / 2 - tableRx(width) - SEAT_OVERHANG;
  return column >= MIN_SIDE_COLUMN ? column : 0;
}
