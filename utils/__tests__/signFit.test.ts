import { describe, it, expect } from "bun:test";
import { NEON_SIDE_STYLE, fitSign } from "../../components/game2/signText";
import { TABLE_LINES, pickTableLine } from "../../components/game2/tableLines";
import { sideColumnWidth } from "../../components/game2/tableGeometry";

const NARROWEST_SIDE_SIGN = 160 - 60; // minimum column, less the glow and tilt

describe("side signs", () => {
  it("every line fits the narrowest side column", () => {
    for (const line of TABLE_LINES) {
      const fit = fitSign(line, NARROWEST_SIDE_SIGN, 240, NEON_SIDE_STYLE);
      expect(fit).not.toBeNull();
      expect(fit!.w).toBeLessThanOrEqual(NARROWEST_SIDE_SIGN);
      expect(fit!.h).toBeLessThanOrEqual(240);
    }
  });

  it("the two signs at a table show different lines", () => {
    for (const seed of ["a", "room-1", "4bf9f8ca-3935-4c78"]) {
      expect(pickTableLine(seed, 0).line).not.toBe(pickTableLine(seed, 1).line);
    }
  });

  it("no room beside the table on a phone, room on a laptop", () => {
    expect(sideColumnWidth(390)).toBe(0);
    expect(sideColumnWidth(768)).toBe(0);
    expect(sideColumnWidth(1280)).toBeGreaterThan(0);
  });
});
