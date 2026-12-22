"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import contextlib
import io
import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "secret-recovery.json").read_text(encoding="utf-8"))
SECRET = FIXTURE["secret"]
FIRST = "a" * 12
EARLY, CONSTANT = oracle.EXERCISES
FILES = {EARLY: "early_exit.py", CONSTANT: "constant_time.py"}


def program(folder, name, old="", new=""):
    """Load a program of the kit. With `old` and `new`, change it first, as a control does."""
    path = ROOT / folder / name
    if not old:
        return run_game.load_program(path)
    source = path.read_text(encoding="utf-8")
    assert source.count(old) == 1, old
    space = {}
    exec(source.replace(old, new), space)
    return lambda: space["recover"]


def play(start, exercise):
    """Play one game without showing what the program prints."""
    with contextlib.redirect_stdout(io.StringIO()):
        return run_game.play(start(), exercise)


class CountTests(unittest.TestCase):
    def test_the_counts_from_cmp_and_wc_are_reproduced(self):
        self.assertEqual(oracle.DELIMITER.encode("ascii").hex(), FIXTURE["delimiter_hex"])
        early, constant = oracle.Game(EARLY, SECRET), oracle.Game(CONSTANT, SECRET)
        for row in FIXTURE["rows"]:
            self.assertEqual(early.measure(row["guess"]), row["early_exit"], row["guess"])
            self.assertEqual(constant.measure(row["guess"]), row["constant_time"], row["guess"])

    def test_the_solution_measures_as_often_as_the_outside_tool(self):
        recover = program("solutions", FILES[EARLY])()
        for example in FIXTURE["attacks"]:
            game = oracle.Game(EARLY, example["secret"])
            self.assertEqual(recover(game), example["recovered"])
            result = game.finish(example["recovered"])
            self.assertTrue(result.won)
            self.assertIn(f"Guesses measured: {example['guesses_measured']}.", result.detail)


class GameTests(unittest.TestCase):
    def test_the_sizes_the_limits_and_what_info_gives_away(self):
        self.assertEqual(oracle.ALPHABET, FIXTURE["alphabet"])
        self.assertEqual(len(oracle.ALPHABET) ** oracle.SECRET_LENGTH, int(FIXTURE["different_secrets"]))
        self.assertEqual((oracle.SECRET_LENGTH, oracle.MEASUREMENT_LIMIT, oracle.INFO_LIMIT), (12, 456, 8))
        for exercise in oracle.EXERCISES:
            self.assertEqual(oracle.Game(exercise, SECRET).info(), {"length": 12, "alphabet": FIXTURE["alphabet"]})
            # A program can call these two methods and nothing else of the game.
            offered, _ = run_game.open_oracle(oracle.Game(exercise, SECRET))
            self.assertEqual([name for name in dir(offered) if not name.startswith("_")], ["info", "measure"])

    def test_every_game_has_a_new_secret(self):
        secrets = [oracle.new_secret() for _ in range(400)]
        self.assertEqual(len(set(secrets)), 400)
        for secret in secrets:
            self.assertRegex(secret, r"\A[a-z0-9.-]{12}\Z")
        # Every place uses the whole alphabet. By chance, 400 draws always show more than 30 of the 38 characters.
        for characters in zip(*secrets):
            self.assertGreater(len(set(characters)), 30)
        for exercise in oracle.EXERCISES:
            details = {oracle.create_game(exercise).finish(FIRST).detail for _ in range(8)}
            self.assertEqual(len(details), 8)

    def test_only_the_whole_secret_wins(self):
        for exercise, title in ((EARLY, "Secret recovered"), (CONSTANT, "The guess was right")):
            result = oracle.Game(exercise, SECRET).finish(SECRET)
            self.assertEqual((result.won, result.title), (True, title))
            self.assertEqual("this was luck" in result.detail, exercise == CONSTANT)
            for place in range(12):
                wrong = "b" if SECRET[place] == "a" else "a"
                result = oracle.Game(exercise, SECRET).finish(SECRET[:place] + wrong + SECRET[place + 1:])
                self.assertEqual((result.won, result.title), (False, "Not the hidden secret"))
                self.assertIn("Characters that match: 11 of 12.", result.detail)
                self.assertEqual("examines 13 bytes for every guess" in result.detail, exercise == CONSTANT)

    def test_an_answer_that_cannot_be_a_secret_stops_the_game(self):
        def finish(answer):
            return oracle.Game(EARLY, SECRET).finish(answer)

        with self.assertRaisesRegex(TypeError, r'it is bytes. Add .decode\("ascii"\)'):
            finish(SECRET.encode())
        for wrong in (None, 7, True, list(SECRET), {"secret": SECRET}):
            with self.assertRaisesRegex(TypeError, "must return the secret as one text string"):
                finish(wrong)
        for wrong in ("", SECRET[1:], SECRET + "a", SECRET + "\n"):
            with self.assertRaisesRegex(ValueError, f"has the length {len(wrong)}"):
                finish(wrong)
        for wrong in (SECRET.upper(), SECRET[1:] + " ", SECRET[1:] + "_", SECRET[1:] + "\x01"):
            with self.assertRaisesRegex(ValueError, "has a character that is not in the alphabet"):
                finish(wrong)

    def test_wrong_arguments_and_extra_calls_stop_the_game(self):
        for arguments in ((), (FIRST, FIRST), (5,), (None,), ([FIRST],)):
            with self.assertRaisesRegex(TypeError, "needs one guess as one text string"):
                oracle.Game(EARLY, SECRET).measure(*arguments)
        with self.assertRaisesRegex(TypeError, "but it is bytes"):
            oracle.Game(EARLY, SECRET).measure(bytes(12))
        for wrong in ("", "k3", FIRST + "a", "A" * 12, "?" * 12):
            with self.assertRaisesRegex(ValueError, "has the length|has a character that is not in the alphabet"):
                oracle.Game(EARLY, SECRET).measure(wrong)
        for arguments in (("length",), (1, 2), (None,), (b"",), ({},)):
            with self.assertRaisesRegex(TypeError, "nothing between the parentheses"):
                oracle.Game(EARLY, SECRET).info(*arguments)
        game = oracle.Game(EARLY, SECRET)
        for _ in range(8):
            game.info()
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
            game.info()
        for _ in range(456):
            game.measure(FIRST)
        with self.assertRaisesRegex(RuntimeError, "allows 456 oracle calls, and your program made call number 457"):
            game.measure(FIRST)


class ProgramTests(unittest.TestCase):
    def test_the_solution_wins_and_the_control_does_not(self):
        solution = program("solutions", FILES[EARLY])
        # The control keeps the first candidate, whatever its count is.
        control = program("solutions", FILES[EARLY], "examined > position + 1", "examined > 0")
        for _ in range(5):
            self.assertEqual(play(solution, EARLY).title, "Secret recovered")
            for start, exercise in ((control, EARLY), (solution, CONSTANT)):
                result = play(start, exercise)
                self.assertEqual(result.title, "Not the hidden secret")
                self.assertIn(f'returned "{FIRST}"', result.detail)
                self.assertIn("Guesses measured: 12.", result.detail)

    def test_the_other_programs_only_guess(self):
        # Theory: 1 win in 9 * 10**18 games.
        for folder, exercise in (("starters", EARLY), ("starters", CONSTANT), ("solutions", CONSTANT)):
            for _ in range(5):
                self.assertEqual(play(program(folder, FILES[exercise]), exercise).title, "Not the hidden secret")

    def test_the_constant_time_solution_prints_equal_counts(self):
        printed = io.StringIO()
        with contextlib.redirect_stdout(printed):
            run_game.play(program("solutions", FILES[CONSTANT])(), CONSTANT)
        self.assertIn(str([13] * 38), printed.getvalue())

    def test_the_command_line_picks_the_exercise_and_counts(self):
        for folder, name, line in (
            ("solutions", FILES[EARLY], "early-exit: 2/2 wins"),
            ("starters", FILES[EARLY], "early-exit: 0/2 wins"),
            ("starters", FILES[CONSTANT], "constant-time: 0/2 wins"),
        ):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / name), "--trials", "2"]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
