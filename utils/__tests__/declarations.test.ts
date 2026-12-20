import { describe, it, expect } from "bun:test";
import {
  ALL_DECLARATIONS,
  validDeclarationsAbove,
  isValidDeclaration,
  formatDeclaration,
} from "../declarations";

describe("ALL_DECLARATIONS", () => {
  it("starts with 31 and ends with 21", () => {
    expect(ALL_DECLARATIONS[0]).toBe(31);
    expect(ALL_DECLARATIONS[ALL_DECLARATIONS.length - 1]).toBe(21);
  });
  it("has 21 entries", () => expect(ALL_DECLARATIONS.length).toBe(21));
});

// Every claim must meet or beat the current call (miadicegame.com rules)
describe("validDeclarationsAbove", () => {
  it("returns all declarations when current is null", () =>
    expect(validDeclarationsAbove(null)).toEqual(ALL_DECLARATIONS));

  it("above 65: 65 itself, the doubles, and MiA!", () =>
    expect(validDeclarationsAbove(65)).toEqual([65, 11, 22, 33, 44, 55, 66, 21]));

  it("above MiA!: only MiA! (the chain)", () =>
    expect(validDeclarationsAbove(21)).toEqual([21]));
});

describe("isValidDeclaration", () => {
  it("62 is valid above 31", () => expect(isValidDeclaration(62, 31)).toBe(true));
  it("a tie is valid (meets the call)", () => expect(isValidDeclaration(54, 54)).toBe(true));
  it("31 is not valid above 62", () => expect(isValidDeclaration(31, 62)).toBe(false));
  it("11 beats 65 (any double beats any non-double)", () =>
    expect(isValidDeclaration(11, 65)).toBe(true));
  it("21 is valid above 66", () => expect(isValidDeclaration(21, 66)).toBe(true));
  it("26 is never a valid declaration", () =>
    expect(isValidDeclaration(26, null)).toBe(false));
});

describe("formatDeclaration", () => {
  it("21 → MiA! (21)", () => expect(formatDeclaration(21)).toBe("MiA! (21)"));
  it("66 → 66", () => expect(formatDeclaration(66)).toBe("66"));
  it("62 → 62", () => expect(formatDeclaration(62)).toBe("62"));
});
