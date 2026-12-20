// Room cosmetics: the table felt and the cup everyone plays with. The host
// picks them in the lobby; quick-match rooms get a random pair at creation.
// Ids are what rooms.table_style / rooms.cup_color store; colors live in
// theme.ts (TABLE_STYLES, CUP_COLORS).

export const TABLE_STYLE_IDS = ["poker", "charcoal", "burgundy", "navy"] as const;
// The table cups. Red is the default; Black is reserved for the Black Super Cup.
export const CUP_COLOR_IDS = ["red", "yellow", "pink", "blue", "silver", "white"] as const;

export type TableStyleId = (typeof TABLE_STYLE_IDS)[number];
export type CupColorId = (typeof CUP_COLOR_IDS)[number];

export interface TableLook {
  tableStyle: TableStyleId;
  cupColor: CupColorId;
}

export const DEFAULT_TABLE_LOOK: TableLook = { tableStyle: "charcoal", cupColor: "red" };

function pick<T>(items: readonly T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length) % items.length];
}

export function randomTableLook(rand: () => number = Math.random): TableLook {
  return { tableStyle: pick(TABLE_STYLE_IDS, rand), cupColor: pick(CUP_COLOR_IDS, rand) };
}

// Room row → look, falling back to the default for unknown/missing values
export function resolveTableLook(row: { table_style?: string | null; cup_color?: string | null }): TableLook {
  const tableStyle = TABLE_STYLE_IDS.find((id) => id === row.table_style) ?? DEFAULT_TABLE_LOOK.tableStyle;
  const cupColor = CUP_COLOR_IDS.find((id) => id === row.cup_color) ?? DEFAULT_TABLE_LOOK.cupColor;
  return { tableStyle, cupColor };
}
