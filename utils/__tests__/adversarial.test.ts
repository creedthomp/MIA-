import { describe, it, expect } from "bun:test";
import { ALL_DECLARATIONS, isValidDeclaration, validDeclarationsAbove, formatDeclaration } from "../declarations";
import { beats, getCategory, getRank } from "../rollHierarchy";
import { rollToDeclaration } from "../dice";
import { resolveChallenge } from "../challenge";
import { applyLifeLoss } from "../lives";
import { nextActivePlayer, isGameOver, getWinner } from "../turnOrder";
import { turnSecondsLeft, isTurnOverdue, TURN_SECONDS, TIMEOUT_REPORT_DELAY_MS } from "../turnClock";
import { placementDelta, getTier, tierFloor, streakBonus } from "../ranking";
import { isQuickMatch, isRanked } from "../roomType";
import { BUNDLE_ONLY_SUPER_CUPS, SUPER_CUP_BUNDLE_ID, SUPER_CUP_IDS, ownedSuperCups, ownsAllSuperCups, superCupItemId } from "../superCups";
import { CATALOG } from "../../supabase/functions/_shared/catalog";
import { resolveAvatar } from "../avatar";
import type { DieValue, Player, Roll } from "@/types/game";

// Server twins (supabase/functions/_shared/turns.ts) — copied here because the
// edge function imports Deno-only URLs. Keep in sync with that file.
function serverGetRank(d: number): number {
  if (d === 21) return 1000;
  if (d % 11 === 0) return 100 + d / 11;
  return d;
}
function serverIsRealCall(d: number): boolean {
  const hi = Math.floor(d / 10);
  const lo = d % 10;
  return Number.isInteger(d) && hi >= 1 && hi <= 6 && lo >= 1 && lo <= hi;
}

const FACES: DieValue[] = [1, 2, 3, 4, 5, 6];
const everyRoll: Roll[] = FACES.flatMap((a) => FACES.map((b) => (a >= b ? [a, b] : [b, a]) as Roll));

describe("roll reading", () => {
  it("every pair of dice reads higher die first and is a valid call", () => {
    for (const r of everyRoll) {
      const d = rollToDeclaration(r);
      expect(ALL_DECLARATIONS).toContain(d);
      expect(Math.floor(d / 10)).toBeGreaterThanOrEqual(d % 10);
    }
  });

  it("2 and 6 is 62, and 2-1 is MiA!", () => {
    expect(rollToDeclaration([6, 2])).toBe(62);
    expect(rollToDeclaration([2, 1])).toBe(21);
    expect(getCategory(21)).toBe("mia");
    expect(formatDeclaration(21)).toBe("MiA! (21)");
  });

  it("ALL_DECLARATIONS holds 21 distinct calls in strictly ascending rank", () => {
    expect(new Set(ALL_DECLARATIONS).size).toBe(21);
    for (let i = 1; i < ALL_DECLARATIONS.length; i++) {
      expect(getRank(ALL_DECLARATIONS[i])).toBeGreaterThan(getRank(ALL_DECLARATIONS[i - 1]));
    }
  });
});

describe("hierarchy", () => {
  it("MiA! beats 66, 66 beats 11, 11 beats 65", () => {
    expect(beats(21, 66)).toBe(true);
    expect(beats(66, 11)).toBe(true);
    expect(beats(11, 65)).toBe(true);
    expect(beats(65, 11)).toBe(false);
  });

  it("nothing beats MiA!, and MiA! doesn't beat itself", () => {
    for (const d of ALL_DECLARATIONS) expect(beats(d, 21)).toBe(false);
  });

  it("lowest normal is 31", () => {
    expect(ALL_DECLARATIONS[0]).toBe(31);
  });
});

describe("meet-or-beat calls", () => {
  it("a tie is allowed at every level", () => {
    for (const d of ALL_DECLARATIONS) expect(isValidDeclaration(d, d)).toBe(true);
  });

  it("MiA! chain: MiA! after MiA! is the only call left", () => {
    expect(validDeclarationsAbove(21)).toEqual([21]);
    expect(isValidDeclaration(66, 21)).toBe(false);
  });

  it("after 66 only 66 and MiA! remain", () => {
    expect(validDeclarationsAbove(66)).toEqual([66, 21]);
  });

  it("a normal can't follow a double", () => {
    expect(isValidDeclaration(65, 11)).toBe(false);
  });

  it("fresh round allows every real call", () => {
    expect(validDeclarationsAbove(null)).toEqual(ALL_DECLARATIONS);
  });

  it("rejects impossible calls: 12, 77, 10, 0, 7, 70, 100, 21.5, -21", () => {
    for (const bad of [12, 77, 10, 0, 7, 70, 100, 21.5, -21, 13, 56]) {
      expect(isValidDeclaration(bad, null)).toBe(false);
    }
  });
});

describe("server mirror (_shared/turns.ts)", () => {
  it("getRank agrees on every real call", () => {
    for (const d of ALL_DECLARATIONS) expect(serverGetRank(d)).toBe(getRank(d));
  });

  it("isRealCall accepts exactly ALL_DECLARATIONS in 0..120", () => {
    const real: number[] = [];
    for (let d = -30; d <= 120; d++) if (serverIsRealCall(d)) real.push(d);
    expect(real.sort((a, b) => a - b)).toEqual([...ALL_DECLARATIONS].sort((a, b) => a - b));
    expect(serverIsRealCall(21.5)).toBe(false);
  });
});

describe("challenge", () => {
  it("MiA! claim backed by MiA! is honest", () => {
    expect(resolveChallenge("A", "B", 21, [2, 1]).wasHonest).toBe(true);
  });

  it("MiA! claim on 66 is a bluff", () => {
    const o = resolveChallenge("A", "B", 21, [6, 6]);
    expect(o.wasHonest).toBe(false);
    expect(o.loserUserId).toBe("B");
  });

  it("exact tie is honest; challenger loses", () => {
    const o = resolveChallenge("A", "B", 33, [3, 3]);
    expect(o.wasHonest).toBe(true);
    expect(o.loserUserId).toBe("A");
  });

  it("a normal never backs a double claim", () => {
    expect(resolveChallenge("A", "B", 11, [6, 5]).wasHonest).toBe(false);
  });

  it("honesty matches meet-or-beat for every roll × claim", () => {
    for (const r of everyRoll) {
      for (const claim of ALL_DECLARATIONS) {
        const honest = resolveChallenge("A", "B", claim, r).wasHonest;
        expect(honest).toBe(!beats(claim, rollToDeclaration(r)));
      }
    }
  });

  it("always exactly 1 strike", () => {
    expect(resolveChallenge("A", "B", 21, [3, 1]).livesLost).toBe(1);
  });
});

function makePlayer(id: string, order: number, lives = 5): Player {
  return { userId: id, displayName: id, lives, turnOrder: order, isActive: lives > 0, avatar: resolveAvatar({ id }) };
}

describe("lives", () => {
  it("never drops below 0 and deactivates at 0", () => {
    const [p] = applyLifeLoss([makePlayer("A", 0, 1)], "A", 3);
    expect(p.lives).toBe(0);
    expect(p.isActive).toBe(false);
  });

  it("losing a life at 0 stays at 0", () => {
    const [p] = applyLifeLoss([makePlayer("A", 0, 0)], "A", 1);
    expect(p.lives).toBe(0);
    expect(p.isActive).toBe(false);
  });

  it("only the loser is touched", () => {
    const out = applyLifeLoss([makePlayer("A", 0), makePlayer("B", 1)], "A", 1);
    expect(out[1].lives).toBe(5);
  });

  it("five strikes eliminate", () => {
    let ps = [makePlayer("A", 0), makePlayer("B", 1)];
    for (let i = 0; i < 5; i++) ps = applyLifeLoss(ps, "A", 1);
    expect(ps[0].isActive).toBe(false);
    expect(isGameOver(ps)).toBe(true);
    expect(getWinner(ps)?.userId).toBe("B");
  });
});

describe("turn order", () => {
  const four = () => [makePlayer("A", 0), makePlayer("B", 1), makePlayer("C", 2), makePlayer("D", 3)];

  it("continues from an eliminated current player's seat", () => {
    const ps = four().map((p) => (p.userId === "C" ? { ...p, lives: 0, isActive: false } : p));
    expect(nextActivePlayer(ps, "C").userId).toBe("D");
  });

  it("eliminated last seat wraps to the first", () => {
    const ps = four().map((p) => (p.userId === "D" ? { ...p, lives: 0, isActive: false } : p));
    expect(nextActivePlayer(ps, "D").userId).toBe("A");
  });

  it("reversed direction goes backwards and wraps", () => {
    expect(nextActivePlayer(four(), "B", -1).userId).toBe("A");
    expect(nextActivePlayer(four(), "A", -1).userId).toBe("D");
  });

  it("reversed direction skips eliminated seats", () => {
    const ps = four().map((p) => (p.userId === "D" ? { ...p, lives: 0, isActive: false } : p));
    expect(nextActivePlayer(ps, "A", -1).userId).toBe("C");
  });

  it("ignores array order, uses turnOrder", () => {
    const ps = four().reverse();
    expect(nextActivePlayer(ps, "A").userId).toBe("B");
  });

  it("throws with no active players", () => {
    expect(() => nextActivePlayer([makePlayer("A", 0, 0)], "A")).toThrow();
  });

  it("no players left → no winner, game over", () => {
    const ps = [makePlayer("A", 0, 0), makePlayer("B", 1, 0)];
    expect(isGameOver(ps)).toBe(true);
    expect(getWinner(ps)).toBeNull();
  });
});

describe("turn clock", () => {
  it("full clock at start, 0 at end, never negative", () => {
    expect(turnSecondsLeft(0, 0)).toBe(TURN_SECONDS);
    expect(turnSecondsLeft(0, TURN_SECONDS * 1000)).toBe(0);
    expect(turnSecondsLeft(0, TURN_SECONDS * 1000 + 99999)).toBe(0);
  });

  it("not overdue until the report delay passes", () => {
    const end = TURN_SECONDS * 1000;
    expect(isTurnOverdue(0, end)).toBe(false);
    expect(isTurnOverdue(0, end + TIMEOUT_REPORT_DELAY_MS - 1)).toBe(false);
    expect(isTurnOverdue(0, end + TIMEOUT_REPORT_DELAY_MS)).toBe(true);
  });
});

describe("ranking", () => {
  it("placement deltas are zero-sum-ish and winner gains", () => {
    for (let n = 2; n <= 6; n++) {
      expect(placementDelta(1, n)).toBeGreaterThan(0);
      expect(placementDelta(n, n)).toBeLessThan(0);
    }
    expect(placementDelta(1, 2)).toBe(8);
    expect(placementDelta(2, 2)).toBe(-4);
  });

  it("tiers at boundaries and below zero", () => {
    expect(getTier(-10).name).toBe("Mark");
    expect(getTier(299).name).toBe("Mark");
    expect(getTier(300).name).toBe("Fibber");
    expect(tierFloor(2600)).toBe(2500);
  });

  it("streak bonus caps at 25", () => {
    expect(streakBonus(2)).toBe(0);
    expect(streakBonus(3)).toBe(5);
    expect(streakBonus(100)).toBe(25);
  });
});

describe("room types", () => {
  it("only classic quick match is ranked", () => {
    expect(isRanked("quickmatch")).toBe(true);
    expect(isRanked("quickmatch_super")).toBe(false);
    expect(isRanked("private")).toBe(false);
    expect(isQuickMatch("private")).toBe(false);
    expect(isQuickMatch("quickmatch_super")).toBe(true);
  });
});

describe("super cups", () => {
  it("only owned supercup entitlements count", () => {
    const e = new Set([superCupItemId("orange"), "supercup_bogus", "gold"]);
    expect(ownedSuperCups(e)).toEqual(["orange"]);
  });

  it("the bundle counts as owned only with all six", () => {
    const five = new Set(SUPER_CUP_IDS.filter((id) => id !== "gold").map(superCupItemId));
    expect(ownsAllSuperCups(five)).toBe(false);
    expect(ownsAllSuperCups(new Set([...five, superCupItemId("gold")]))).toBe(true);
  });

  it("client and server catalogs agree", () => {
    for (const id of SUPER_CUP_IDS) {
      const item = CATALOG[superCupItemId(id)];
      expect(item?.kind).toBe("supercup");
      expect(item?.bundleOnly ?? false).toBe(BUNDLE_ONLY_SUPER_CUPS.includes(id));
    }
    const bundle = CATALOG[SUPER_CUP_BUNDLE_ID];
    expect(bundle?.kind).toBe("bundle");
    expect([...(bundle?.grants ?? [])].sort()).toEqual(SUPER_CUP_IDS.map(superCupItemId).sort());
  });
});
