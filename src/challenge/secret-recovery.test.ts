import type { StudentGame, StudentOutcome } from "crypto-lab-hidden-bit/experiments";
import { describe, expect, it } from "vitest";

import fixture from "../../python/fixtures/secret-recovery.json";
import { bytesExaminedConstant, bytesExaminedVulnerable, constantTimeCompare, vulnerableCompare } from "../timing/compare";
import { DEFAULT_ALPHABET, makeIdealOracle } from "../timing/measure";
import type { Defense } from "../timing/types";
import {
  FULL_SEARCH,
  FULL_WIDTH,
  INFO_LIMIT,
  MEASUREMENT_LIMIT,
  SECRET_LENGTH,
  createSecretRecoveryChallenge,
  evaluateAnswer,
  explainAnswer,
  newSecret
} from "./secret-recovery";

type Game = StudentGame<string>;
const DEFENSES: readonly Defense[] = ["vulnerable", "constant-time"];
const { secret: SECRET, rows, attacks } = fixture;
const FIRST = "a".repeat(12);

const start = (defense: Defense = "vulnerable", secret = SECRET): Game => createSecretRecoveryChallenge(defense, { secret });
const info = async (game: Game) => (await game.oracles.info([])) as { length: number; alphabet: string };
const measure = async (game: Game, guess: unknown): Promise<number> => (await game.oracles.measure(guess)) as number;
const finish = async (game: Game, raw: unknown): Promise<StudentOutcome> => game.finish(game.parseResult(raw));

/** The worked solution keeps the candidate that lets the comparison go on past its position. */
const goesOn = (examined: number, position: number): boolean => examined > position + 1;
/** The control keeps every candidate, whatever its count is. */
const anyCount = (examined: number): boolean => examined > 0;

/** Run one of the lab's two comparison functions and count the bytes of the secret that it really reads. */
function bytesRead(compare: typeof vulnerableCompare, secret: string, guess: string): number {
  let count = 0;
  const watched = {
    length: secret.length,
    charCodeAt(index: number): number {
      count += 1;
      return secret.charCodeAt(index);
    }
  };
  compare(watched as unknown as string, guess);
  return count;
}

async function attack(game: Game, keep: (examined: number, position: number) => boolean = goesOn): Promise<string> {
  const { length, alphabet } = await info(game);
  let known = "";
  for (let position = 0; position < length; position += 1) {
    const filler = alphabet[0].repeat(length - position - 1);
    for (const candidate of alphabet) {
      if (keep(await measure(game, known + candidate + filler), position)) {
        known += candidate;
        break;
      }
    }
  }
  return known;
}

describe("the secret recovery game", () => {
  it("pins the sizes, the limits and what info() gives away", async () => {
    expect([SECRET_LENGTH, FULL_WIDTH, MEASUREMENT_LIMIT, INFO_LIMIT]).toEqual([12, 13, 456, 8]);
    expect(DEFAULT_ALPHABET).toBe(fixture.alphabet);
    expect(BigInt(DEFAULT_ALPHABET.length) ** BigInt(SECRET_LENGTH)).toBe(BigInt(fixture.different_secrets));
    expect(FULL_SEARCH).toBe("about 9 × 10¹⁸");
    expect(Number(fixture.different_secrets).toExponential(0)).toBe("9e+18");
    for (const defense of DEFENSES) {
      const game = start(defense);
      expect(Object.keys(game.oracles)).toEqual(["info", "measure"]);
      const given = await info(game);
      expect(given).toEqual({ length: 12, alphabet: "abcdefghijklmnopqrstuvwxyz0123456789-." });
      expect(await info(game)).toEqual(given);
    }
  });

  it("gives the counts that cmp and wc give", async () => {
    const weak = start("vulnerable");
    const fixed = start("constant-time");
    for (const row of rows) {
      expect(await measure(weak, row.guess), row.guess).toBe(row.early_exit);
      expect(await measure(fixed, row.guess), row.guess).toBe(row.constant_time);
    }
    // Every possible count is in the table, from a wrong first byte to a complete comparison.
    expect(new Set(rows.map((row) => row.early_exit)).size).toBe(FULL_WIDTH);
  });

  it("counts with the lab's own oracle and comparisons", async () => {
    const delimiter = String.fromCharCode(Number.parseInt(fixture.delimiter_hex, 16));
    const weak = start("vulnerable");
    const fixed = start("constant-time");
    for (const { guess } of rows) {
      const sent = [SECRET + delimiter, guess + delimiter] as const;
      expect(await measure(weak, guess)).toBe(makeIdealOracle(SECRET, "vulnerable").measure(guess));
      expect(await measure(weak, guess)).toBe(bytesExaminedVulnerable(...sent));
      expect(await measure(fixed, guess)).toBe(bytesExaminedConstant(...sent));
      // The count is also what the two comparison functions of Section 2 do when they run.
      expect(await measure(weak, guess)).toBe(bytesRead(vulnerableCompare, ...sent));
      expect(await measure(fixed, guess)).toBe(bytesRead(constantTimeCompare, ...sent));
    }
  });

  it("needs as many measurements as the outside tool for the same secrets, and never more than the budget", async () => {
    for (const example of attacks) {
      const game = start("vulnerable", example.secret);
      const outcome = await finish(game, await attack(game));
      expect(outcome).toMatchObject({ won: true, title: "Secret recovered" });
      expect(outcome.record).toMatchObject({ returned: example.recovered, guesses_measured: example.guesses_measured });
      // Each position is found at the measurement that the outside tool names.
      const measured = outcome.queries.filter((query) => query.method === "measure");
      (example.steps ?? []).forEach(({ known, guesses_measured }, position) => {
        const { input, output } = measured[guesses_measured - 1]!;
        expect([input.startsWith(known), Number(output) > position + 1], known).toEqual([true, true]);
      });
    }
    // The last character of the alphabet at every position is the most expensive secret.
    expect(Math.max(...attacks.map((example) => example.guesses_measured))).toBe(MEASUREMENT_LIMIT);
  });

  it("is won by the attack in fresh games, and not when the program ignores the counts", async () => {
    for (let round = 0; round < 3; round += 1) {
      const game = createSecretRecoveryChallenge("vulnerable");
      const outcome = await finish(game, await attack(game));
      expect([outcome.won, outcome.title]).toEqual([true, "Secret recovered"]);

      // Without the count nothing speaks against the first candidate, so the control keeps it at every position.
      const control = createSecretRecoveryChallenge("vulnerable");
      const answer = await attack(control, anyCount);
      expect(answer).toBe(FIRST);
      const lost = await finish(control, answer);
      expect([lost.won, lost.title]).toEqual([false, "Not the hidden secret"]);
    }
  });

  it("gives the same count for every guess with the constant-time comparison, so the attack loses", async () => {
    const game = createSecretRecoveryChallenge("constant-time");
    const answer = await attack(game);
    expect(answer).toBe(FIRST);
    const outcome = await finish(game, answer);
    expect([outcome.won, outcome.title]).toEqual([false, "Not the hidden secret"]);
    expect(outcome.record).toMatchObject({ comparison: "constant-time", guesses_measured: 12 });

    // No position and no candidate changes the count, and neither does the secret itself.
    const seen = new Set<number>();
    const again = start("constant-time");
    for (const candidate of DEFAULT_ALPHABET) seen.add(await measure(again, SECRET.slice(0, 5) + candidate + SECRET.slice(6)));
    expect([...seen]).toEqual([FULL_WIDTH]);
  });

  it("makes a new secret for every game", async () => {
    const secrets = Array.from({ length: 400 }, () => newSecret());
    expect(new Set(secrets).size).toBe(400);
    for (const secret of secrets) expect(secret).toMatch(/^[a-z0-9.-]{12}$/);
    // 400 draws leave out one of the 38 characters at one position with a chance of 0.01 for all positions together.
    // Fewer than 30 different characters at a position never happens by chance.
    for (let position = 0; position < SECRET_LENGTH; position += 1) {
      expect(new Set(secrets.map((secret) => secret[position])).size).toBeGreaterThan(30);
    }
    // The games themselves use such secrets.
    for (const defense of DEFENSES) {
      const hidden = await Promise.all(Array.from({ length: 8 }, async () => {
        const outcome = await finish(createSecretRecoveryChallenge(defense), FIRST);
        return (outcome.record as { secret: string }).secret;
      }));
      expect(new Set(hidden).size).toBe(8);
    }
  });

  it("needs every character of the secret", () => {
    expect(evaluateAnswer(SECRET, SECRET)).toEqual({ matching: 12, won: true });
    for (let position = 0; position < SECRET_LENGTH; position += 1) {
      const wrong = SECRET[position] === "a" ? "b" : "a";
      const answer = SECRET.slice(0, position) + wrong + SECRET.slice(position + 1);
      expect(evaluateAnswer(answer, SECRET), answer).toEqual({ matching: 11, won: false });
    }
    // The right characters at other positions are not enough.
    expect(evaluateAnswer([...SECRET].reverse().join(""), SECRET).won).toBe(false);
    expect(evaluateAnswer(FIRST, SECRET)).toEqual({ matching: 1, won: false });
  });

  it("explains every result in plain words", () => {
    const work = "A full search has about 9 × 10¹⁸ secrets to try.";
    const note = "The constant-time comparison examines 13 bytes for every guess, so its count shows nothing about the secret. ";
    expect(explainAnswer(SECRET, SECRET, "vulnerable", 259)).toEqual({
      title: "Secret recovered",
      detail: `“k3-x.a90bbq7” is the hidden secret of this game. Guesses measured: 259. ${work}`
    });
    expect(explainAnswer(SECRET, SECRET, "constant-time", 0)).toEqual({
      title: "The guess was right",
      detail: `“k3-x.a90bbq7” is the hidden secret of this game. ${note}So this was luck. Guesses measured: 0. ${work}`
    });
    for (const [defense, extra] of [["vulnerable", ""], ["constant-time", note]] as const) {
      expect(explainAnswer("k3-xaaaaaaaa", SECRET, defense, 38)).toEqual({
        title: "Not the hidden secret",
        detail: `Your program returned “k3-xaaaaaaaa”, but the secret was “k3-x.a90bbq7”. Characters that match: 5 of 12. ${extra}Guesses measured: 38. ${work}`
      });
    }
  });

  it("stops the game when the answer cannot be a secret", () => {
    const { parseResult } = start();
    expect(parseResult(SECRET)).toBe(SECRET);
    expect(() => parseResult(new TextEncoder().encode(SECRET))).toThrow('must return the secret as text (str), but it is bytes. Add .decode("ascii")');
    for (const wrong of [7, null, true, [...SECRET], { secret: SECRET }]) {
      expect(() => parseResult(wrong)).toThrow("recover(oracle) must return the secret as one text string (str) with exactly 12 characters");
    }
    for (const [wrong, length] of [["", 0], [SECRET.slice(1), 11], [`${SECRET}a`, 13], [`${SECRET}\n`, 13], ["😀".repeat(6), 6]] as const) {
      expect(() => parseResult(wrong)).toThrow(`but this text has the length ${length}.`);
    }
    for (const wrong of [SECRET.toUpperCase(), `${SECRET.slice(1)} `, `${SECRET.slice(1)}_`, `${SECRET.slice(1)}\u0001`, `${SECRET.slice(1)}é`]) {
      expect(() => parseResult(wrong)).toThrow("but this text has a character that is not in the alphabet");
    }
  });

  it("stops the game at a wrong guess, an argument to info() or too many calls", async () => {
    const cases: [unknown, string][] = [
      [[], "oracle.measure needs one guess as one text string"],
      [[FIRST, FIRST], "needs one guess as one text string"],
      [[FIRST], "needs one guess as one text string"],
      [5, "needs one guess as one text string"],
      [null, "needs one guess as one text string"],
      [new Uint8Array(12), "needs one guess as text (str), but it is bytes"],
      ["", "the length 0"],
      ["k3", "the length 2"],
      [`${FIRST}a`, "the length 13"],
      ["A".repeat(12), "a character that is not in the alphabet"],
      ["?".repeat(12), "a character that is not in the alphabet"]
    ];
    for (const [value, message] of cases) {
      const game = start();
      await expect(measure(game, value), String(value)).rejects.toThrow(message);
      // The first broken rule ends the game, even when the program catches the error.
      await expect(measure(game, FIRST)).rejects.toThrow("This game has ended");
      await expect(finish(game, SECRET)).rejects.toThrow("This game has ended");
    }
    for (const value of ["length", [1, 2], null, new Uint8Array(0), {}]) {
      await expect(start().oracles.info(value)).rejects.toThrow("nothing between the parentheses");
    }
    const reader = start();
    for (let call = 0; call < 8; call += 1) await info(reader);
    await expect(info(reader)).rejects.toThrow("at most 8 calls");
    const observer = start();
    for (let call = 0; call < 456; call += 1) await measure(observer, FIRST);
    await expect(measure(observer, FIRST)).rejects.toThrow("this game allows 456 oracle calls, and your program made call number 457");
  });

  it("returns a record and the transcript after the game, and accepts one answer only", async () => {
    const game = start("vulnerable");
    await info(game);
    await measure(game, FIRST);
    await measure(game, SECRET);
    const outcome = await finish(game, "k3-x.a90bbqa");
    expect(outcome.won).toBe(false);
    expect(outcome.record).toEqual({
      comparison: "vulnerable",
      secret: SECRET,
      returned: "k3-x.a90bbqa",
      matching_characters: 11,
      guesses_measured: 2
    });
    expect(outcome.detail).toContain("Guesses measured: 2.");
    expect(outcome.queries.map((query) => query.method)).toEqual(["info (public)", "measure", "measure"]);
    expect(outcome.queries[1]).toMatchObject({ input: FIRST, output: "1" });
    await expect(finish(game, SECRET)).rejects.toThrow("This game has ended");
  });
});
