import { describe, it, expect } from "bun:test";
import { resolveChallenge } from "../challenge";

const A = "user-A";
const B = "user-B";

describe("resolveChallenge", () => {
  it("honest roll: challenger takes a strike", () => {
    const outcome = resolveChallenge(A, B, 62, [6, 2]);
    expect(outcome.wasHonest).toBe(true);
    expect(outcome.loserUserId).toBe(A);
    expect(outcome.livesLost).toBe(1);
  });

  it("roll beats the claim: still honest", () => {
    const outcome = resolveChallenge(A, B, 62, [4, 4]);
    expect(outcome.wasHonest).toBe(true);
    expect(outcome.loserUserId).toBe(A);
  });

  it("lying roll: bluffer takes a strike", () => {
    const outcome = resolveChallenge(A, B, 62, [5, 1]);
    expect(outcome.wasHonest).toBe(false);
    expect(outcome.loserUserId).toBe(B);
    expect(outcome.livesLost).toBe(1);
  });

  it("includes the actual roll in outcome", () => {
    const outcome = resolveChallenge(A, B, 62, [6, 2]);
    expect(outcome.actualRoll).toEqual([6, 2]);
    expect(outcome.declared).toBe(62);
  });
});
