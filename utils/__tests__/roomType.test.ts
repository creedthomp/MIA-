import { describe, it, expect } from "bun:test";
import { isQuickMatch, isRanked } from "../roomType";

describe("room types", () => {
  it("only classic quick match is ranked", () => {
    expect(isRanked("quickmatch")).toBe(true);
    expect(isRanked("quickmatch_super")).toBe(false);
    expect(isRanked("private")).toBe(false);
  });

  it("both quick match types are matchmade", () => {
    expect(isQuickMatch("quickmatch")).toBe(true);
    expect(isQuickMatch("quickmatch_super")).toBe(true);
    expect(isQuickMatch("private")).toBe(false);
  });
});
