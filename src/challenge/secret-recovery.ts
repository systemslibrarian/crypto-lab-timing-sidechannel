/**
 * Challenge game: recover a hidden secret from the number of bytes that a comparison examines.
 *
 * Every game makes a new secret with the lab's own generator. The student's program sends guesses.
 * For each guess it receives one number from the lab's idealised oracle: how many bytes the
 * comparison examined before it returned. The number is counted and never timed. The program returns
 * the whole secret. The lab's own constant-time comparison decides if it is right.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue
} from "crypto-lab-hidden-bit/experiments";

import { constantTimeCompare } from "../timing/compare";
import { DEFAULT_ALPHABET, generateSecret, makeIdealOracle } from "../timing/measure";
import type { Defense } from "../timing/types";
import { correctCharacters } from "../timing/verdict";

/** The secret has as many characters as the one in Section 3 of the page. */
export const SECRET_LENGTH = 12;
/** Enough to measure every character of the alphabet once at every position: 12 × 38. */
export const MEASUREMENT_LIMIT = SECRET_LENGTH * DEFAULT_ALPHABET.length;
/** `oracle.info()` is free and always returns the same values. */
export const INFO_LIMIT = 8;
/** Bytes in one complete comparison: the secret and the fixed delimiter after it. */
export const FULL_WIDTH = SECRET_LENGTH + 1;
/** The number of different secrets, 38 to the power 12, as text for the result. */
export const FULL_SEARCH = "about 9 × 10¹⁸";

const RULE = `with exactly ${SECRET_LENGTH} characters from oracle.info()["alphabet"]`;

export interface AnswerResult {
  /** Characters of the answer that are right at their position. */
  readonly matching: number;
  /** The only win condition: every character of the answer is right. */
  readonly won: boolean;
}

/** A new secret for one game. Every character of the alphabet is equally likely at every position. */
export function newSecret(): string {
  return generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH);
}

/** Judge one answer with the lab's own comparison. */
export function evaluateAnswer(answer: string, secret: string): AnswerResult {
  return { matching: correctCharacters(answer, secret), won: constantTimeCompare(secret, answer) };
}

/** Say what happened in plain words. The secret may appear here, because the game is over. */
export function explainAnswer(
  answer: string,
  secret: string,
  defense: Defense,
  measurements: number
): { readonly title: string; readonly detail: string } {
  const { matching, won } = evaluateAnswer(answer, secret);
  const fixed = defense === "constant-time";
  const note = fixed
    ? `The constant-time comparison examines ${FULL_WIDTH} bytes for every guess, so its count shows nothing about the secret. `
    : "";
  const work = `Guesses measured: ${measurements}. A full search has ${FULL_SEARCH} secrets to try.`;
  if (won) {
    return {
      title: fixed ? "The guess was right" : "Secret recovered",
      detail: `“${secret}” is the hidden secret of this game. ${note}${fixed ? "So this was luck. " : ""}${work}`
    };
  }
  return {
    title: "Not the hidden secret",
    detail: `Your program returned “${answer}”, but the secret was “${secret}”. Characters that match: ${matching} of ${SECRET_LENGTH}. ${note}${work}`
  };
}

/** Accept only a text that could be a secret of this game. `what` names it in the error. */
function readSecretText(value: unknown, what: string): string {
  if (value instanceof Uint8Array) {
    throw new Error(`${what} as text (str), but it is bytes. Add .decode("ascii") to turn bytes into text.`);
  }
  if (typeof value !== "string") {
    throw new Error(`${what} as one text string (str) ${RULE}.`);
  }
  const characters = Array.from(value);
  if (characters.length !== SECRET_LENGTH) {
    throw new Error(`${what} ${RULE}, but this text has the length ${characters.length}.`);
  }
  if (!characters.every((character) => DEFAULT_ALPHABET.includes(character))) {
    throw new Error(`${what} ${RULE}, but this text has a character that is not in the alphabet. The alphabet has small letters, digits, the dash and the dot.`);
  }
  return value;
}

export interface SecretRecoveryOptions {
  /** A fixed secret for tests. Real games always make a new one. */
  readonly secret?: string;
}

/** One fresh game for the browser Challenge. */
export function createSecretRecoveryChallenge(
  defense: Defense,
  options: SecretRecoveryOptions = {}
): StudentGame<string> {
  const secret = options.secret ?? newSecret();
  const oracle = makeIdealOracle(secret, defense);

  return createBudgetedGame<string>({
    budget: MEASUREMENT_LIMIT,
    publicLimit: INFO_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          if (!Array.isArray(argument) || argument.length !== 0) {
            throw new Error("Call oracle.info() with nothing between the parentheses.");
          }
          return { length: oracle.length, alphabet: DEFAULT_ALPHABET };
        }
      },
      measure: {
        counted: true,
        run(argument: unknown): WireValue {
          return oracle.measure(readSecretText(argument, "oracle.measure needs one guess"));
        }
      }
    },
    parseResult: (raw) => readSecretText(raw, "recover(oracle) must return the secret"),
    judge(answer, log): KitJudgement {
      const measurements = log.filter((entry) => entry.method === "measure").length;
      const result = evaluateAnswer(answer, secret);
      return {
        won: result.won,
        ...explainAnswer(answer, secret, defense, measurements),
        record: {
          comparison: defense,
          secret,
          returned: answer,
          matching_characters: result.matching,
          guesses_measured: measurements
        }
      };
    }
  });
}
