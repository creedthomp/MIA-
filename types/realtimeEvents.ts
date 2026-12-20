import type { Declaration, Roll } from "./game";
import type { SuperCupId } from "@/utils/superCups";

export type RealtimeEventType =
  | "ROLL_DECLARED"
  | "CHALLENGE"
  | "CHALLENGE_CANCELLED"
  | "CHALLENGE_RESOLVED"
  | "LIFE_LOST"
  | "ROUND_STARTED"
  | "GAME_OVER"
  | "EMOTE"
  | "SUPER_CUP"
  | "PLAYER_LEFT"
  | "TURN_TIMED_OUT"
  | "ROLL_CONCEDED";

// Spec: docs/emote-spec.md
export type EmoteId =
  // Voiced
  | "objection"
  | "boo"
  | "cheer"
  | "cry"
  | "think"
  | "trust"
  | "erm"
  | "noway"
  | "pain"
  | "laugh"
  | "sweat"
  | "idle"
  | "scream"
  | "attack"
  // Silent
  | "watching"
  | "clown"
  | "mia"
  | "gg"
  | "salty"
  | "slow"
  | "crown"; // exclusive to the current global #1 ("MIA")

export interface EmotePayload {
  userId: string;
  emote: EmoteId;
}

export interface RollDeclaredPayload {
  userId: string;
  declaration: Declaration;
  nextUserId: string; // decided by declare-roll (direction, Blue/Purple Cups)
}

// Announces a spent Super Cup to the table (never sent for the secret Black Cup)
export interface SuperCupPayload {
  userId: string;
  cupId: SuperCupId;
}

export interface ChallengePayload {
  challengerUserId: string;
}

export interface ChallengeResolvedPayload {
  wasHonest: boolean;
  challengerUserId: string;
  loserUserId: string;
  livesLost: number;
  shielded?: boolean; // loser's Black Cup absorbed the strike
  newLives: number;
  isEliminated: boolean;
  revealedRoll: Roll;
  declared: Declaration;
}

export interface LifeLostPayload {
  userId: string;
  newLives: number;
  isEliminated: boolean;
}

export interface RoundStartedPayload {
  currentTurnUserId: string;
  playerOrder: string[]; // userIds in turn order, used to sync all clients
}

export interface GameOverPayload {
  winnerUserId: string;
}

// A player left the table (walked out, or dropped past the grace period),
// or ran out their turn clock — announced so everyone sees why
export interface PlayerNoticePayload {
  userId: string;
}

// Rolled under the call and owned up: the dice are shown and they take a strike
export interface RollConcededPayload {
  userId: string;
  roll: Roll;
  declared: Declaration;
}

export type RealtimeEvent =
  | { type: "ROLL_DECLARED"; payload: RollDeclaredPayload }
  | { type: "CHALLENGE"; payload: ChallengePayload }
  | { type: "CHALLENGE_CANCELLED"; payload: Record<string, never> }
  | { type: "CHALLENGE_RESOLVED"; payload: ChallengeResolvedPayload }
  | { type: "LIFE_LOST"; payload: LifeLostPayload }
  | { type: "ROUND_STARTED"; payload: RoundStartedPayload }
  | { type: "GAME_OVER"; payload: GameOverPayload }
  | { type: "EMOTE"; payload: EmotePayload }
  | { type: "SUPER_CUP"; payload: SuperCupPayload }
  | { type: "PLAYER_LEFT"; payload: PlayerNoticePayload }
  | { type: "TURN_TIMED_OUT"; payload: PlayerNoticePayload }
  | { type: "ROLL_CONCEDED"; payload: RollConcededPayload };
