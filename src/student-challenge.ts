// The Challenge panel: two games that the student attacks with a Python program.

import "crypto-lab-hidden-bit/experiments/style.css";
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace
} from "crypto-lab-hidden-bit/experiments";

import constantTimeSolution from "../python/solutions/constant_time.py?raw";
import earlyExitSolution from "../python/solutions/early_exit.py?raw";
import constantTimeStarter from "../python/starters/constant_time.py?raw";
import earlyExitStarter from "../python/starters/early_exit.py?raw";
import {
  FULL_SEARCH,
  FULL_WIDTH,
  INFO_LIMIT,
  MEASUREMENT_LIMIT,
  SECRET_LENGTH,
  createSecretRecoveryChallenge
} from "./challenge/secret-recovery";
import { DEFAULT_ALPHABET } from "./timing/measure";

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return ""; }';

const SYMBOLS = DEFAULT_ALPHABET.length;
/** The worked attack needs between 1 and 38 measurements for a character, so 19.5 on average. */
const AVERAGE_MEASUREMENTS = (SECRET_LENGTH * (SYMBOLS + 1)) / 2;

const SUCCESS = `Success is the share of fresh games you won. You win a game only when all ${SECRET_LENGTH} characters of your answer are right. A program that only guesses wins 1 of ${FULL_SEARCH} games. The result is about the two comparison functions of this lab and an exact count of bytes. It says nothing about a real service.`;

const INPUT_HINT = `Return the secret as one text string (str) with exactly ${SECRET_LENGTH} characters, for example "k3-x.a90bbq7".`;

const API = `def recover(oracle) -> str. oracle.info() returns a dictionary with "length", the number ${SECRET_LENGTH}, and "alphabet", a text with the ${SYMBOLS} possible characters. oracle.measure(guess) takes a text of ${SECRET_LENGTH} characters from the alphabet. It returns a whole number: how many bytes the comparison examined. It never says if the guess was right.`;

const BUDGET = `oracle.measure() answers at most ${MEASUREMENT_LIMIT} times in one game (${SECRET_LENGTH} × ${SYMBOLS} = ${MEASUREMENT_LIMIT}). oracle.info() is free, and you may call it up to ${INFO_LIMIT} times. You get one answer per game.`;

const DELIMITER_NOTE = `Each character is one byte. The oracle adds one fixed byte at the end of the secret and at the end of your guess. This byte is the trailing delimiter from Section 3. So a complete comparison examines ${SECRET_LENGTH} + 1 = ${FULL_WIDTH} bytes.`;

const CHANNEL_NOTE =
  "This is the idealised channel of Section 3. The count is exact, and no clock takes part. A real attacker measures time. The same work does not always take the same time. This is called noise, and because of it a real attacker must repeat each measurement many times.";

const LINKS = [
  {
    href: "https://doi.org/10.17487/RFC8439",
    label: "RFC 8439, section 4: what an attacker gains when the comparison time shows how many bytes at the start are equal"
  },
  {
    href: "https://www.usenix.org/conference/usenixsecurity16/technical-sessions/presentation/almeida",
    label: "Almeida and others (2016): how to verify that an implementation is constant-time"
  }
];

export const earlyExitExercise: StudentExercise<string> = {
  id: "timing-early-exit",
  label: "Recover the secret from the early-exit comparison",
  description: "The early-exit comparison is the vulnerable one. It stops at the first wrong byte. So the number of bytes that it examines depends on the secret.",
  inputHint: INPUT_HINT,
  apiHint: API,
  metric: { kind: "recovery", explanation: SUCCESS },
  card: {
    construction:
      "The lab’s own early-exit comparison from Section 2. It compares the secret with your guess, byte by byte, from left to right. It returns at the first byte that differs.",
    game: "Every game has a new secret. Send guesses, compare the counts that you receive, and return the secret.",
    budget: BUDGET,
    predict: `Before you run anything, calculate two numbers. How many guesses does a full search need at most, if each guess only tells you “right” or “wrong”? How many measurements does your attack need at most?`,
    notes: [
      "An example with a short secret: the secret is “cab” and the guess is “cup”. The first byte is right and the second byte is wrong. So the comparison examines 2 bytes and returns.",
      DELIMITER_NOTE,
      CHANNEL_NOTE
    ],
    links: LINKS
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: earlyExitStarter, apiHint: API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: earlyExitSolution,
    title: "Keep the character that lets the comparison go on",
    prediction: `Every fresh game is won: 100% success. The program needs ${AVERAGE_MEASUREMENTS} measurements on average, and never more than ${MEASUREMENT_LIMIT}.`,
    explanation: `The program finds the secret from left to right. The characters that it has found already are right, so the comparison always reaches the next position. There the program tries one character after another. These are the candidates. A wrong candidate stops the comparison at this position. Only the right candidate lets the comparison examine at least one more byte, so its count is higher. Each position has ${SYMBOLS} candidates, so ${SECRET_LENGTH} positions need at most ${SECRET_LENGTH} × ${SYMBOLS} = ${MEASUREMENT_LIMIT} measurements. A full search must try all ${SECRET_LENGTH} characters together. It has ${SYMBOLS} × ${SYMBOLS} × … × ${SYMBOLS} (${SECRET_LENGTH} times) secrets to try, and that is ${FULL_SEARCH}. The constant-time comparison never stops early, so its count is the same for every guess. Try it in the second exercise.`
  },
  createGame: () => createSecretRecoveryChallenge("vulnerable")
};

export const constantTimeExercise: StudentExercise<string> = {
  id: "timing-constant-time",
  label: "Try the same attack on the constant-time comparison",
  description: "The constant-time comparison always examines every byte. It returns only after the last one.",
  inputHint: INPUT_HINT,
  apiHint: API,
  metric: { kind: "recovery", explanation: SUCCESS },
  card: {
    construction:
      "The lab’s own constant-time comparison from Section 2. It examines the same bytes in the same order, but it does not stop at a difference. It collects all differences and decides at the end.",
    game: "Every game has a new secret, as before. Find it, or find out why you cannot.",
    budget: BUDGET,
    predict:
      "Before you run anything, decide which count you will receive for a right character and which one for a wrong character. What will your program from the first exercise return here?",
    notes: [DELIMITER_NOTE, CHANNEL_NOTE],
    links: LINKS
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: constantTimeStarter, apiHint: API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: constantTimeSolution,
    title: "All candidates have the same count, so only a guess is left",
    prediction: `0% success. One guess of the whole secret is right in 1 of ${FULL_SEARCH} games.`,
    explanation: `The comparison examines all ${FULL_WIDTH} bytes for every guess. So the count is ${FULL_WIDTH} for the right candidate and also for the ${SYMBOLS - 1} wrong ones. It says nothing about the secret, and more measurements do not help. The worked program of the first exercise keeps the first candidate that lets the comparison go on. Here every candidate does that, so the program keeps the first one at every position and always returns “aaaaaaaaaaaa”. This result is about counted bytes. It does not prove that the comparison takes the same time on every computer. Section 4 explains what can still go wrong.`
  },
  createGame: () => createSecretRecoveryChallenge("constant-time")
};

const QUICK_REFERENCE =
  "Keep the name <code>recover</code> and its parameter <code>oracle</code>. <code>recover(oracle)</code> returns the secret as text (<code>str</code>), not bytes.";
const CALL_REFERENCE =
  "An oracle call gives you its answer directly: <code>count = oracle.measure(guess)</code>.";
const TEXT_REFERENCE =
  "Text: <code>alphabet[0]</code> is the first character, <code>a + b</code> joins two texts, <code>\"a\" * 3</code> is <code>\"aaa\"</code>, and <code>for c in alphabet:</code> goes through all characters.";

/** Correct the parts of the shared panel that do not fit a game with text and hundreds of calls. */
function adaptPanel(panel: HTMLElement): void {
  for (const item of panel.querySelectorAll("#student-python-reference li")) {
    const text = item.textContent ?? "";
    if (text.includes("returns bytes")) item.innerHTML = QUICK_REFERENCE;
    else if (text.includes("oracle.encrypt(m)")) item.innerHTML = CALL_REFERENCE;
    else if (text.includes("byte format on the card")) item.innerHTML = TEXT_REFERENCE;
  }
  // One game makes hundreds of measurements. They scroll inside a box of their own (main.css), so that
  // the solution and the kit stay near the result. The attributes make the box work with the keyboard.
  const calls = panel.querySelector<HTMLElement>("#student-trace");
  calls?.setAttribute("tabindex", "0");
  calls?.setAttribute("role", "region");
  calls?.setAttribute("aria-label", "Calls in the last game");
  // The box with the printed text has the same name as the section around it. Give it a name of its own.
  const printed = panel.querySelector("#student-output");
  printed?.removeAttribute("aria-labelledby");
  printed?.setAttribute("aria-label", "Printed text");
}

export function mountTimingChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add("student-workspace");
  return mountStudentWorkspace(panel, {
    exercises: [earlyExitExercise, constantTimeExercise],
    kind: "Recover",
    level: "Advanced",
    heading: "Challenge",
    kicker: "STUDENT-WRITTEN PYTHON",
    goal: `Recover a hidden secret of ${SECRET_LENGTH} characters from the number of bytes that a comparison examines.`,
    intro:
      "Section 3 recovers a secret for you, one character at a time. Now you write this attack yourself in Python. You use the idealised channel: your program sends a guess and receives the exact number of bytes that the comparison examined. In the second exercise you try the same attack on the constant-time comparison.",
    rules: `Every game makes a new random secret of ${SECRET_LENGTH} characters. Each character is one of ${SYMBOLS}: a small letter, a digit, a dash or a dot. You win when all ${SECRET_LENGTH} characters of your answer are right. An exception, a wrong return type, too many calls or a timeout stops the run as an error. A guess or an answer that does not have exactly ${SECRET_LENGTH} characters from the alphabet does the same. An error is never counted as a win.`,
    runtimeHint:
      "Every game starts your program again from the beginning, with a new secret. Your Python and the lab’s comparison both run inside this page. A program that needs more than 4 seconds for one game is stopped, and the next run starts clean.",
    traceHint:
      "This shows each guess that your program sent and the count that it received. The secret appears only here, after your program has returned its answer.",
    languages: ["python"],
    classroom: {
      title: "A classroom experiment",
      steps: [
        "In Section 3, choose the vulnerable target and the idealised channel, and launch the attack. Write down how many measurements it makes for the whole secret.",
        "Calculate how many secrets a full search has to try. Compare this number with the number from the first step.",
        "Write the attack for the first exercise. The result shows how many guesses your program measured in the last game.",
        "Change your program so that it needs fewer measurements. Which measurements tell you nothing new?",
        "Run your program in the second exercise. Explain the answer that it returns, or the error that it stops with. Then explain why no program can do better than a guess there."
      ],
      handIn:
        "Export the result after each exercise, because one file holds only the last run. Hand in your program, both files and your answers to the last two steps."
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: "timing-sidechannel-python-kit.zip", label: "Download the Python kit" },
    exportFilename: "timing-sidechannel-challenge.json",
    onMount: adaptPanel
  });
}
