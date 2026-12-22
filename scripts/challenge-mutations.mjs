/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/secret-recovery.ts';
export const testFile = 'src/challenge/secret-recovery.test.ts';

const contract = 'pins the sizes, the limits and what info() gives away';
const outside = 'gives the counts that cmp and wc give';
const same = "counts with the lab's own oracle and comparisons";
const cost = 'needs as many measurements as the outside tool for the same secrets, and never more than the budget';
const attack = 'is won by the attack in fresh games, and not when the program ignores the counts';
const constant = 'gives the same count for every guess with the constant-time comparison, so the attack loses';
const fresh = 'makes a new secret for every game';
const condition = 'needs every character of the secret';
const words = 'explains every result in plain words';
const answers = 'stops the game when the answer cannot be a secret';
const calls = 'stops the game at a wrong guess, an argument to info() or too many calls';
const record = 'returns a record and the transcript after the game, and accepts one answer only';

const judge = 'won: constantTimeCompare(secret, answer)';

export const mutations = [
  // The win condition: every character of the answer is right.
  { name: 'eleven right characters are enough', owner: condition,
    before: judge, after: 'won: correctCharacters(answer, secret) >= SECRET_LENGTH - 1' },
  { name: 'the last character is not compared', owner: condition,
    before: judge, after: 'won: constantTimeCompare(secret.slice(0, -1), answer.slice(0, -1))' },
  { name: 'the first character is not compared', owner: condition,
    before: judge, after: 'won: constantTimeCompare(secret.slice(1), answer.slice(1))' },
  { name: 'the right characters in another order are enough', owner: condition,
    before: judge, after: 'won: constantTimeCompare([...secret].sort().join(""), [...answer].sort().join(""))' },
  { name: 'a wrong answer wins and the secret loses', owner: condition,
    before: judge, after: 'won: !constantTimeCompare(secret, answer)' },
  { name: 'the answer is compared with itself', owner: condition,
    before: judge, after: 'won: constantTimeCompare(answer, answer)' },
  { name: 'every finished game is a win', owner: record,
    before: 'won: result.won,', after: 'won: true,' },
  { name: 'no game is a win', owner: attack,
    before: 'won: result.won,', after: 'won: false,' },
  { name: 'the answer is compared with another secret', owner: attack,
    before: 'const result = evaluateAnswer(answer, secret);', after: 'const result = evaluateAnswer(answer, newSecret());' },
  { name: 'the matching characters are counted from the wrong end', owner: condition,
    before: 'matching: correctCharacters(answer, secret)', after: 'matching: correctCharacters([...answer].reverse().join(""), secret)' },

  // Fresh random values.
  { name: 'every secret is the same', owner: fresh,
    before: 'return generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH);', after: 'return DEFAULT_ALPHABET.slice(0, SECRET_LENGTH);' },
  { name: 'the secret has letters only', owner: fresh,
    before: 'generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH)', after: 'generateSecret(DEFAULT_ALPHABET.slice(0, 26), SECRET_LENGTH)' },
  { name: 'the first character is always the same', owner: fresh,
    before: 'return generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH);', after: 'return "a" + generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH - 1);' },
  { name: 'half of the secret repeats the other half', owner: fresh,
    before: 'return generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH);', after: 'return generateSecret(DEFAULT_ALPHABET, 1).repeat(SECRET_LENGTH);' },
  { name: 'the secret is one character short', owner: fresh,
    before: 'generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH)', after: 'generateSecret(DEFAULT_ALPHABET, SECRET_LENGTH - 1)' },
  { name: 'every game of the page has the same secret', owner: fresh,
    before: 'options.secret ?? newSecret()', after: 'options.secret ?? "k3-x.a90bbq7"' },
  { name: 'the secret is made once and stays the same for all games', owner: fresh,
    before: 'options.secret ?? newSecret()', after: 'options.secret ?? ((globalThis as any).__oneSecret ??= newSecret())' },
  { name: 'the secret of a test is ignored', owner: outside,
    before: 'options.secret ?? newSecret()', after: 'newSecret() ?? options.secret' },

  // The count.
  { name: 'both exercises use the early-exit comparison', owner: constant,
    before: 'makeIdealOracle(secret, defense)', after: 'makeIdealOracle(secret, "vulnerable")' },
  { name: 'both exercises use the constant-time comparison', owner: attack,
    before: 'makeIdealOracle(secret, defense)', after: 'makeIdealOracle(secret, "constant-time")' },
  { name: 'the two comparisons are swapped', owner: same,
    before: 'makeIdealOracle(secret, defense)', after: 'makeIdealOracle(secret, defense === "vulnerable" ? "constant-time" : "vulnerable")' },
  { name: 'the oracle compares with another secret', owner: cost,
    before: 'makeIdealOracle(secret, defense)', after: 'makeIdealOracle(newSecret(), defense)' },
  { name: 'the oracle shows a count that is too high', owner: outside,
    before: 'return oracle.measure(readSecretText(argument, "oracle.measure needs one guess"));',
    after: 'return oracle.measure(readSecretText(argument, "oracle.measure needs one guess")) + 1;' },
  { name: 'the oracle leaves out the delimiter', owner: outside,
    before: 'return oracle.measure(readSecretText(argument, "oracle.measure needs one guess"));',
    after: 'return Math.min(SECRET_LENGTH, oracle.measure(readSecretText(argument, "oracle.measure needs one guess")));' },
  { name: 'the count is the number of right characters, wherever they stand', owner: outside,
    before: 'return oracle.measure(readSecretText(argument, "oracle.measure needs one guess"));',
    after: 'const guess = readSecretText(argument, "oracle.measure needs one guess"); return defense === "vulnerable" ? correctCharacters(guess, secret) + 1 : oracle.measure(guess);' },
  { name: 'the oracle only says right or wrong', owner: outside,
    before: 'return oracle.measure(readSecretText(argument, "oracle.measure needs one guess"));',
    after: 'return oracle.measure(readSecretText(argument, "oracle.measure needs one guess")) === FULL_WIDTH ? FULL_WIDTH : 1;' },

  // What the program receives, and the limits.
  { name: 'info() also gives away the secret', owner: contract,
    before: '{ length: oracle.length, alphabet: DEFAULT_ALPHABET }', after: '{ length: oracle.length, alphabet: DEFAULT_ALPHABET, secret }' },
  { name: 'info() also says which comparison the game uses', owner: contract,
    before: '{ length: oracle.length, alphabet: DEFAULT_ALPHABET }', after: '{ length: oracle.length, alphabet: DEFAULT_ALPHABET, defense: oracle.defense }' },
  { name: 'info() names a wrong length', owner: contract,
    before: 'length: oracle.length,', after: 'length: FULL_WIDTH,' },
  { name: 'info() leaves out a character of the alphabet', owner: contract,
    before: 'alphabet: DEFAULT_ALPHABET }', after: 'alphabet: DEFAULT_ALPHABET.slice(0, -1) }' },
  { name: 'info() shows only the characters of the secret', owner: contract,
    before: 'alphabet: DEFAULT_ALPHABET }', after: 'alphabet: [...new Set(secret)].join("") }' },
  { name: 'the secret is one character shorter', owner: contract,
    before: 'SECRET_LENGTH = 12;', after: 'SECRET_LENGTH = 11;' },
  { name: 'one more measurement is allowed', owner: contract,
    before: 'MEASUREMENT_LIMIT = SECRET_LENGTH * DEFAULT_ALPHABET.length;', after: 'MEASUREMENT_LIMIT = SECRET_LENGTH * DEFAULT_ALPHABET.length + 1;' },
  { name: 'the budget is too small for the most expensive secret', owner: cost,
    before: 'MEASUREMENT_LIMIT = SECRET_LENGTH * DEFAULT_ALPHABET.length;', after: 'MEASUREMENT_LIMIT = SECRET_LENGTH * (DEFAULT_ALPHABET.length - 1);' },
  { name: 'one more call to info() is allowed', owner: contract,
    before: 'INFO_LIMIT = 8', after: 'INFO_LIMIT = 9' },
  { name: 'the full search is described with a wrong number', owner: contract,
    before: '"about 9 × 10¹⁸"', after: '"about 9 × 10¹²"' },
  { name: 'the width leaves out the delimiter', owner: contract,
    before: 'FULL_WIDTH = SECRET_LENGTH + 1', after: 'FULL_WIDTH = SECRET_LENGTH' },
  { name: 'the limit of measurements is not used', owner: calls,
    before: 'budget: MEASUREMENT_LIMIT,', after: 'budget: 100000,' },
  { name: 'the limit of info() is not used', owner: calls,
    before: 'publicLimit: INFO_LIMIT,', after: 'publicLimit: 100000,' },
  { name: 'measurements are free', owner: calls,
    before: 'counted: true,', after: 'counted: false,' },
  { name: 'info() uses up a measurement', owner: record,
    before: 'counted: false,', after: 'counted: true,' },

  // Wrong arguments and wrong answers.
  { name: 'info() takes any argument', owner: calls,
    before: 'if (!Array.isArray(argument) || argument.length !== 0) {', after: 'if (argument === undefined) {' },
  { name: 'info() takes a list of arguments', owner: calls,
    before: 'if (!Array.isArray(argument) || argument.length !== 0) {', after: 'if (!Array.isArray(argument)) {' },
  { name: 'a guess is not checked', owner: calls,
    before: 'oracle.measure(readSecretText(argument, "oracle.measure needs one guess"))', after: 'oracle.measure(String(argument))' },
  { name: 'the game accepts any answer', owner: answers,
    before: 'parseResult: (raw) => readSecretText(raw, "recover(oracle) must return the secret"),', after: 'parseResult: (raw) => String(raw),' },
  { name: 'bytes get no advice', owner: answers,
    before: 'if (value instanceof Uint8Array) {', after: 'if (value === undefined) {' },
  { name: 'bytes are turned into text', owner: answers,
    before: 'throw new Error(`${what} as text (str), but it is bytes. Add .decode("ascii") to turn bytes into text.`);', after: 'value = new TextDecoder().decode(value);' },
  { name: 'a value that is no text is turned into text', owner: answers,
    before: 'if (typeof value !== "string") {\n    throw new Error(`${what} as one text string (str) ${RULE}.`);\n  }\n  const characters = Array.from(value);',
    after: 'const characters = Array.from(String(value));' },
  { name: 'a text may be too short', owner: answers,
    before: 'if (characters.length !== SECRET_LENGTH) {', after: 'if (characters.length > SECRET_LENGTH) {' },
  { name: 'a text may be too long', owner: answers,
    before: 'if (characters.length !== SECRET_LENGTH) {', after: 'if (characters.length < SECRET_LENGTH) {' },
  { name: 'the length counts UTF-16 units, not characters', owner: answers,
    before: 'const characters = Array.from(value);', after: 'const characters = value.split("");' },
  { name: 'any character is accepted', owner: answers,
    before: 'if (!characters.every((character) => DEFAULT_ALPHABET.includes(character))) {', after: 'if (characters.length === 0) {' },
  { name: 'one character of the alphabet is enough', owner: answers,
    before: '!characters.every((character)', after: '!characters.some((character)' },
  { name: 'capital letters are accepted', owner: calls,
    before: 'DEFAULT_ALPHABET.includes(character)', after: 'DEFAULT_ALPHABET.includes(character.toLowerCase())' },

  // The words after the game, and the record.
  { name: 'a win in the second exercise is not called luck', owner: words,
    before: 'title: fixed ? "The guess was right" : "Secret recovered",', after: 'title: "Secret recovered",' },
  { name: 'the note about the constant-time comparison is missing', owner: words,
    before: 'const note = fixed\n', after: 'const note = fixed && won\n' },
  { name: 'the note also appears in the first exercise', owner: words,
    before: 'const note = fixed\n', after: 'const note = fixed || !won\n' },
  { name: 'a loss does not name the secret', owner: words,
    before: 'but the secret was “${secret}”', after: 'but the secret was “${answer}”' },
  { name: 'a loss reports the wrong characters as right', owner: words,
    before: 'Characters that match: ${matching} of', after: 'Characters that match: ${SECRET_LENGTH - matching} of' },
  { name: 'the result reports a wrong number of guesses', owner: record,
    before: '...explainAnswer(answer, secret, defense, measurements),', after: '...explainAnswer(answer, secret, defense, log.length),' },
  { name: 'the record repeats the secret in place of the answer', owner: record,
    before: 'returned: answer,', after: 'returned: secret,' },
  { name: 'the record names a wrong number of matching characters', owner: record,
    before: 'matching_characters: result.matching,', after: 'matching_characters: SECRET_LENGTH - result.matching,' },
  { name: 'the record names a wrong secret', owner: record,
    before: '          secret,\n', after: '          secret: answer,\n' },
  { name: 'the record counts every call as a measurement', owner: record,
    before: 'log.filter((entry) => entry.method === "measure").length', after: 'log.length' },
  { name: 'the record names the other comparison', owner: constant,
    before: 'comparison: defense,', after: 'comparison: defense === "vulnerable" ? "constant-time" : "vulnerable",' },
];
