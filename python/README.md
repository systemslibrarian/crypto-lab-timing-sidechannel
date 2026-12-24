# Timing Side-Channel Python kit

This kit plays the same games as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-timing-sidechannel/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/early_exit.py` and read it. It measures one guess and prints the count.
2. Run it. It returns this first guess, so it wins no games yet.

   ```sh
   python3 run_game.py starters/early_exit.py
   ```

3. Change the program until it wins. Then continue with `starters/constant_time.py`.

On Windows, type `py` instead of `python3`.

## The game

Every game makes a new random secret of 12 characters. Each character is one of 38: a small letter,
a digit, a dash or a dot. Your program sends guesses. For each guess it receives one number: how many
bytes the comparison examined before it returned.

| File | How the comparison works |
| --- | --- |
| `early_exit.py` | It returns at the first byte that differs. |
| `constant_time.py` | It always examines every byte and returns only after the last one. |

An example with a short secret: the secret is `cab` and the guess is `cup`. The first byte is right and the
second byte is wrong. So the early-exit comparison examines 2 bytes and returns.

Each character is one byte. The oracle adds one fixed byte at the end of the secret and at the end of your
guess. So a complete comparison examines 12 + 1 = 13 bytes.

In both exercises, return the whole secret as text, for example `"k3-x.a90bbq7"`. You win when all 12
characters are right.

A program that only guesses wins 1 of about 9 * 10^18 games. You cannot do better than that in the second
exercise. The task there is to find out why.

## The oracle

| Call | What it does |
| --- | --- |
| `oracle.info()` | returns a dictionary with `"length"`, the number 12, and `"alphabet"`, a text with the 38 possible characters. |
| `oracle.measure(guess)` | takes a text of 12 characters from the alphabet, and returns the number of bytes that the comparison examined. |

In one game you may call `oracle.measure` 456 times (12 * 38) and `oracle.info` 8 times.
`oracle.measure` never says if the guess was right.

A guess or an answer with a wrong length or a wrong character, bytes in place of text, or too many calls
stops the run as an error, as on the page.

The number is counted, and nothing here measures time. A real attacker measures time. The same work does not
always take the same time. This is called noise, and because of it a real attacker must repeat each
measurement many times.

## What is in the kit

- `starters/`: programs for you to finish.
- `solutions/`: one worked answer for each exercise. Try it yourself first.
- `oracle.py`: the two comparisons and the rules of the game.
- `run_game.py`: plays the games and counts the wins. It prints your success rate with a 95% interval.
  Add `--trials 100` to play more games.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions. You do not need them here.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

The code is for this game only. To compare real secrets in Python, use `hmac.compare_digest` from the
standard library. The kit never uses a network.
