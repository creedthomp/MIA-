import type { Player, Declaration, Roll } from "@/types/game";
import type { RealtimeEvent } from "@/types/realtimeEvents";

export type GamePhase =
  | "waiting"           // between rounds
  | "my_turn_pre_roll"  // my turn, haven't rolled yet
  | "my_turn_declare"   // I've rolled, need to pick a declaration
  | "others_turn"       // not my turn
  | "challenge_pending" // challenge in progress
  | "game_over";

// Server truth for a resync (reconnect, or a round-start broadcast that never came)
export interface ServerSnapshot {
  players: { userId: string; lives: number; isActive: boolean }[];
  turn: {
    currentTurnUserId: string;
    previousTurnUserId: string | null;
    currentDeclaration: Declaration | null;
  } | null; // null: game not in play — only lives are synced
}

export interface GameSlice {
  gamePlayers: Player[];
  currentDeclaration: Declaration | null;
  currentTurnUserId: string | null;
  previousTurnUserId: string | null;
  myActualRoll: Roll | null;
  phase: GamePhase;
  winnerId: string | null;
  lastEvent: RealtimeEvent | null;

  initGame: (players: Player[], myUserId: string) => void;
  applyBroadcastEvent: (event: RealtimeEvent, myUserId: string) => void;
  setMyRoll: (roll: Roll) => void;
  syncFromServer: (snapshot: ServerSnapshot, myUserId: string) => void;
  // Blue Cup: declare without rolling (true), or back out to rolling (false)
  setPassing: (passing: boolean) => void;
  resetGame: () => void;
}

const INITIAL_STATE = {
  gamePlayers: [] as Player[],
  currentDeclaration: null as Declaration | null,
  currentTurnUserId: null as string | null,
  previousTurnUserId: null as string | null,
  myActualRoll: null as Roll | null,
  phase: "waiting" as GamePhase,
  winnerId: null as string | null,
  lastEvent: null as RealtimeEvent | null,
};

// Seat order for a new round: the whole table (eliminated seats too, so no one
// changes seats) rotated so the starter goes first
export function roundPlayerOrder(players: Player[], starterUserId: string): string[] {
  const seats = [...players].sort((a, b) => a.turnOrder - b.turnOrder);
  const idx = Math.max(0, seats.findIndex((p) => p.userId === starterUserId));
  return [...seats.slice(idx), ...seats.slice(0, idx)].map((p) => p.userId);
}

export const createGameSlice = (
  set: (fn: (state: GameSlice) => Partial<GameSlice>) => void
): GameSlice => ({
  ...INITIAL_STATE,

  initGame: (players, _myUserId) =>
    set(() => ({ ...INITIAL_STATE, gamePlayers: players })),

  applyBroadcastEvent: (event, myUserId) =>
    set((state) => {
      const players = state.gamePlayers;

      switch (event.type) {
        case "ROUND_STARTED": {
          const { currentTurnUserId, playerOrder } = event.payload;
          const updatedPlayers = players.map((p) => ({
            ...p,
            turnOrder: playerOrder.indexOf(p.userId),
          }));
          return {
            lastEvent: event,
            gamePlayers: updatedPlayers,
            currentTurnUserId,
            previousTurnUserId: null,
            currentDeclaration: null,
            myActualRoll: null,
            phase: currentTurnUserId === myUserId ? "my_turn_pre_roll" : "others_turn",
          };
        }

        case "ROLL_DECLARED": {
          // The server picks who's next (turn direction, Super Cups)
          const { userId, declaration, nextUserId } = event.payload;
          return {
            lastEvent: event,
            currentDeclaration: declaration,
            previousTurnUserId: userId,
            currentTurnUserId: nextUserId,
            phase: nextUserId === myUserId ? "my_turn_pre_roll" : "others_turn",
          };
        }

        case "CHALLENGE": {
          return { lastEvent: event, phase: "challenge_pending" };
        }

        case "CHALLENGE_CANCELLED": {
          // Challenger's edge function call failed — revert everyone to playable state
          return {
            lastEvent: event,
            phase: state.currentTurnUserId === myUserId ? "my_turn_pre_roll" : "others_turn",
          };
        }

        case "CHALLENGE_RESOLVED": {
          // Life changes arrive via LIFE_LOST; a new round starts via ROUND_STARTED
          return { lastEvent: event, phase: "waiting" };
        }

        case "LIFE_LOST": {
          const { userId, newLives, isEliminated } = event.payload;
          return {
            lastEvent: event,
            gamePlayers: players.map((p) =>
              p.userId === userId ? { ...p, lives: newLives, isActive: !isEliminated } : p
            ),
          };
        }

        case "GAME_OVER": {
          return {
            lastEvent: event,
            winnerId: event.payload.winnerUserId,
            phase: "game_over",
          };
        }

        default:
          return { lastEvent: event };
      }
    }),

  // A roll that lands after the turn moved on (timed out, player left) is dropped
  setMyRoll: (roll) =>
    set((state) =>
      state.phase === "my_turn_pre_roll" ? { myActualRoll: roll, phase: "my_turn_declare" } : {}
    ),

  syncFromServer: ({ players, turn }, myUserId) =>
    set((state) => {
      const gamePlayers = state.gamePlayers.map((p) => {
        const s = players.find((x) => x.userId === p.userId);
        return s ? { ...p, lives: s.lives, isActive: s.isActive } : p;
      });
      if (!turn) return { gamePlayers };

      // Same turn I've already rolled on — keep my roll
      const unchanged =
        state.phase === "my_turn_declare" &&
        state.currentTurnUserId === turn.currentTurnUserId &&
        state.currentDeclaration === turn.currentDeclaration;
      return {
        gamePlayers,
        currentTurnUserId: turn.currentTurnUserId,
        previousTurnUserId: turn.previousTurnUserId,
        currentDeclaration: turn.currentDeclaration,
        ...(unchanged
          ? {}
          : {
              myActualRoll: null,
              phase: turn.currentTurnUserId === myUserId ? "my_turn_pre_roll" : "others_turn",
            }),
      };
    }),

  setPassing: (passing) =>
    set(() => ({ myActualRoll: null, phase: passing ? "my_turn_declare" : "my_turn_pre_roll" })),

  resetGame: () => set(() => ({ ...INITIAL_STATE })),
});
