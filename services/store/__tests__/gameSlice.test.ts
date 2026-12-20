import { describe, it, expect, beforeEach } from "bun:test";
import { createGameSlice, roundPlayerOrder, type GameSlice } from "../gameSlice";
import type { Player } from "@/types/game";
import { resolveAvatar } from "@/utils/avatar";

function makePlayer(id: string, turnOrder: number, isActive = true): Player {
  return { userId: id, displayName: id, lives: isActive ? 5 : 0, turnOrder, isActive, avatar: resolveAvatar({ id }) };
}

// Minimal store: the slice over a plain object
function makeStore(): { get: () => GameSlice } {
  let state: GameSlice;
  const set = (fn: (s: GameSlice) => Partial<GameSlice>) => { state = { ...state, ...fn(state) }; };
  state = createGameSlice(set);
  return { get: () => state };
}

const ME = "A";

describe("gameSlice", () => {
  let store: ReturnType<typeof makeStore>;

  beforeEach(() => {
    store = makeStore();
    store.get().initGame([makePlayer("A", 0), makePlayer("B", 1), makePlayer("C", 2)], ME);
    store.get().applyBroadcastEvent(
      { type: "ROUND_STARTED", payload: { currentTurnUserId: ME, playerOrder: ["A", "B", "C"] } },
      ME,
    );
  });

  it("applies a roll on my turn", () => {
    store.get().setMyRoll([6, 2]);
    expect(store.get().phase).toBe("my_turn_declare");
    expect(store.get().myActualRoll).toEqual([6, 2]);
  });

  it("drops a roll that lands after my turn timed out", () => {
    // Roll in flight, then the table times me out and opens the next round
    store.get().applyBroadcastEvent({ type: "TURN_TIMED_OUT", payload: { userId: ME } }, ME);
    store.get().applyBroadcastEvent(
      { type: "ROUND_STARTED", payload: { currentTurnUserId: "B", playerOrder: ["B", "C", "A"] } },
      ME,
    );
    store.get().setMyRoll([6, 2]);
    expect(store.get().phase).toBe("others_turn");
    expect(store.get().myActualRoll).toBeNull();
  });

  it("resyncs a stuck reveal from the server's turn state", () => {
    store.get().applyBroadcastEvent({ type: "CHALLENGE", payload: { challengerUserId: ME } }, ME);
    expect(store.get().phase).toBe("challenge_pending");
    store.get().syncFromServer({
      players: [
        { userId: "A", lives: 4, isActive: true },
        { userId: "B", lives: 5, isActive: true },
        { userId: "C", lives: 5, isActive: true },
      ],
      turn: { currentTurnUserId: "B", previousTurnUserId: null, currentDeclaration: null },
    }, ME);
    expect(store.get().phase).toBe("others_turn");
    expect(store.get().currentTurnUserId).toBe("B");
    expect(store.get().gamePlayers.find((p) => p.userId === "A")?.lives).toBe(4);
  });

  it("keeps my roll when a resync finds the same turn", () => {
    store.get().setMyRoll([5, 5]);
    store.get().syncFromServer({
      players: [],
      turn: { currentTurnUserId: ME, previousTurnUserId: null, currentDeclaration: null },
    }, ME);
    expect(store.get().phase).toBe("my_turn_declare");
    expect(store.get().myActualRoll).toEqual([5, 5]);
  });
});

describe("roundPlayerOrder", () => {
  it("keeps every seat in place after an elimination", () => {
    const players = [makePlayer("A", 0), makePlayer("B", 1, false), makePlayer("C", 2), makePlayer("D", 3)];
    expect(roundPlayerOrder(players, "C")).toEqual(["C", "D", "A", "B"]);
  });

  it("seat order is the same cycle round after round", () => {
    const store = makeStore();
    store.get().initGame([makePlayer("A", 0), makePlayer("B", 1), makePlayer("C", 2, false), makePlayer("D", 3)], ME);
    const cycleFrom = (id: string) => {
      const seats = [...store.get().gamePlayers].sort((a, b) => a.turnOrder - b.turnOrder).map((p) => p.userId);
      const i = seats.indexOf(id);
      return [...seats.slice(i), ...seats.slice(0, i)];
    };
    const before = cycleFrom("A");
    for (const starter of ["B", "D", "A"]) {
      const playerOrder = roundPlayerOrder(store.get().gamePlayers, starter);
      store.get().applyBroadcastEvent({ type: "ROUND_STARTED", payload: { currentTurnUserId: starter, playerOrder } }, ME);
      expect(cycleFrom("A")).toEqual(before);
    }
  });
});
