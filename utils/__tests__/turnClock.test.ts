import { describe, it, expect } from "bun:test";
import { TURN_SECONDS, TIMEOUT_REPORT_DELAY_MS, isTurnOverdue, turnSecondsLeft } from "../turnClock";

describe("turnSecondsLeft", () => {
  it("starts at the full clock", () => {
    expect(turnSecondsLeft(1000, 1000)).toBe(TURN_SECONDS);
  });

  it("rounds partial seconds up", () => {
    expect(turnSecondsLeft(0, 500)).toBe(TURN_SECONDS);
    expect(turnSecondsLeft(0, (TURN_SECONDS - 1) * 1000 + 1)).toBe(1);
  });

  it("never goes below zero", () => {
    expect(turnSecondsLeft(0, TURN_SECONDS * 1000)).toBe(0);
    expect(turnSecondsLeft(0, TURN_SECONDS * 5000)).toBe(0);
  });
});

describe("isTurnOverdue", () => {
  const end = TURN_SECONDS * 1000;

  it("is not overdue at zero, before the report delay", () => {
    expect(isTurnOverdue(0, end)).toBe(false);
    expect(isTurnOverdue(0, end + TIMEOUT_REPORT_DELAY_MS - 1)).toBe(false);
  });

  it("is overdue once the report delay has passed", () => {
    expect(isTurnOverdue(0, end + TIMEOUT_REPORT_DELAY_MS)).toBe(true);
  });
});
