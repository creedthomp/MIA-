import type { Declaration, Roll, ChallengeOutcome } from "@/types/game";
import { rollToDeclaration } from "./dice";
import { getRank } from "./rollHierarchy";

export function resolveChallenge(
  challengerUserId: string,
  previousUserId: string,
  declared: Declaration,
  actualRoll: Roll
): ChallengeOutcome {
  const actual = rollToDeclaration(actualRoll);
  // Honest if the real roll meets or beats the claim
  const wasHonest = getRank(actual) >= getRank(declared);

  return {
    challengerUserId,
    previousUserId,
    declared,
    actualRoll,
    wasHonest,
    loserUserId: wasHonest ? challengerUserId : previousUserId,
    livesLost: 1, // one strike, whoever loses the challenge
  };
}
