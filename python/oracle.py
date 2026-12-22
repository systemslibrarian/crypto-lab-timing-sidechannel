"""The secret recovery game: find a hidden secret from the number of bytes that a comparison examines.

Every game makes a new random secret of 12 characters. Your program sends guesses. For each guess it
receives one number: how many bytes the comparison examined before it returned. Your job is to
return the whole secret. In the exercise constant-time the comparison always examines every byte, and
the number says nothing about the secret.

This file is a separate Python version of the game on the page. It uses only the Python standard
library. The number is counted. Nothing here measures time or uses a network.
"""

import secrets
import string
from collections import namedtuple

EXERCISES = ("early-exit", "constant-time")
ALPHABET = string.ascii_lowercase + string.digits + "-."
SECRET_LENGTH = 12
MEASUREMENT_LIMIT = SECRET_LENGTH * len(ALPHABET)  # 456
INFO_LIMIT = 8

# The oracle adds this fixed byte at the end of the secret and of every guess. It is not in the alphabet.
DELIMITER = "\x01"

RULE = f'with exactly {SECRET_LENGTH} characters from oracle.info()["alphabet"]'
FULL_SEARCH = "about 9 * 10**18"  # len(ALPHABET) ** SECRET_LENGTH

Result = namedtuple("Result", "won title detail")


def new_secret():
    """Twelve random characters. Every character of the alphabet is equally likely."""
    return "".join(secrets.choice(ALPHABET) for _ in range(SECRET_LENGTH))


def early_exit_bytes(secret, guess):
    """The vulnerable comparison returns at the first byte that differs. Count the bytes it examined."""
    examined = 0
    for right, sent in zip(secret + DELIMITER, guess + DELIMITER):
        examined += 1
        if right != sent:
            break
    return examined


def constant_time_bytes(secret, guess):
    """The constant-time comparison collects every difference and never stops early. Count its bytes."""
    examined = 0
    difference = 0
    for right, sent in zip(secret + DELIMITER, guess + DELIMITER):
        examined += 1
        difference |= ord(right) ^ ord(sent)
    # The real comparison answers "difference == 0" here. This game needs only the count.
    return examined


def judge(answer, exercise, secret, measurements=0):
    """Check one answer and say in plain words what happened."""
    note = ""
    if exercise == "constant-time":
        note = (
            f"The constant-time comparison examines {SECRET_LENGTH + 1} bytes for every guess, "
            "so its count shows nothing about the secret. "
        )
    work = f"Guesses measured: {measurements}. A full search has {FULL_SEARCH} secrets to try."
    if answer == secret:
        if exercise == "constant-time":
            return Result(True, "The guess was right", f'"{secret}" is the hidden secret of this game. {note}So this was luck. {work}')
        return Result(True, "Secret recovered", f'"{secret}" is the hidden secret of this game. {work}')
    matching = sum(right == sent for right, sent in zip(secret, answer))
    return Result(
        False, "Not the hidden secret",
        f'Your program returned "{answer}", but the secret was "{secret}". '
        f"Characters that match: {matching} of {SECRET_LENGTH}. {note}{work}",
    )


def _read_secret_text(value, what):
    """Accept only a text that could be a secret of this game."""
    if isinstance(value, bytes):
        raise TypeError(f'{what} as text (str), but it is bytes. Add .decode("ascii") to turn bytes into text.')
    if not isinstance(value, str):
        raise TypeError(f"{what} as one text string (str) {RULE}.")
    if len(value) != SECRET_LENGTH:
        raise ValueError(f"{what} {RULE}, but this text has the length {len(value)}.")
    if not all(character in ALPHABET for character in value):
        raise ValueError(
            f"{what} {RULE}, but this text has a character that is not in the alphabet. "
            "The alphabet has small letters, digits, the dash and the dot."
        )
    return value


def _receive_call(arguments):
    """As on the page, one argument arrives as itself, and any other number of them as a list."""
    value = arguments[0] if len(arguments) == 1 else arguments
    return list(value) if isinstance(value, tuple) else value


class Game:
    """One fresh game. Your program receives its methods as `oracle`, all except finish()."""

    def __init__(self, exercise, secret=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._exercise = exercise
        self._secret = secret or new_secret()
        self._count_bytes = early_exit_bytes if exercise == "early-exit" else constant_time_bytes
        self._info_calls = 0
        self._measurements = 0

    def info(self, *arguments):
        """info(): the length of the secret and the alphabet that its characters come from."""
        self._info_calls += 1
        if self._info_calls > INFO_LIMIT:
            raise RuntimeError(f"This game allows at most {INFO_LIMIT} calls to its public helper oracles.")
        if _receive_call(arguments) != []:
            raise TypeError("Call oracle.info() with nothing between the parentheses.")
        return {"length": SECRET_LENGTH, "alphabet": ALPHABET}

    def measure(self, *arguments):
        """measure(guess): how many bytes the comparison examined for your guess."""
        self._measurements += 1
        if self._measurements > MEASUREMENT_LIMIT:
            raise RuntimeError(
                f"Over budget: this game allows {MEASUREMENT_LIMIT} oracle calls, "
                f"and your program made call number {self._measurements} (oracle.measure). "
                "The game ends as an error, never a win."
            )
        guess = _read_secret_text(_receive_call(arguments), "oracle.measure needs one guess")
        return self._count_bytes(self._secret, guess)

    def finish(self, answer):
        """Check the answer of your program. run_game.py calls this after your program has ended."""
        answer = _read_secret_text(answer, "recover(oracle) must return the secret")
        return judge(answer, self._exercise, self._secret, self._measurements)


def create_game(exercise):
    return Game(exercise)
