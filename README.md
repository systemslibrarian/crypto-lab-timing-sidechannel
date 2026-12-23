# crypto-lab-timing-sidechannel

## What It Is

`crypto-lab-timing-sidechannel` is a browser demo of a timing side-channel attack
against a non-constant-time secret comparison. It pairs a **vulnerable** comparison
that returns on the first mismatched byte with a **constant-time** comparison that
always examines the full width, and then lets you act as the attacker: a random
secret is generated in memory, hidden from the attack code, and recovered one
character at a time using nothing but measured execution time. The cryptographic
subject is constant-time comparison itself — the building block used to verify MACs,
password hashes, and tokens — under a side-channel threat model where the attacker
observes timing rather than output. It is an educational demonstration, not a
production library.

At the end of the page is the **Challenge**. Students write their own Python attack on the same
two comparisons and measure how often it works. See
[Challenge: recover the secret from the number of examined bytes](#challenge-recover-the-secret-from-the-number-of-examined-bytes).

## When to Use It

- Use it to teach *why* constant-time comparison is mandatory for secrets, because it
  turns an abstract warning into a secret you watch get extracted from timing alone.
- Use it in secure-coding workshops alongside `crypto-lab-timing-oracle`, because this
  lab goes deep on the attacker's statistical recovery while that one tours where
  leaks live across several primitives.
- Use it to motivate code review rules against `==`/`memcmp` on secrets, because the
  early-exit pattern it attacks is exactly the one those rules forbid.
- Do NOT use it as a constant-time library, because the "constant-time" comparator
  here is the correct source-level pattern, not an engine-level guarantee in a JS JIT.
- Do NOT read a noisy "partial recovery" run as proof of safety, because the same leak
  recovers in full with more measurements or a precise timer.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-timing-sidechannel](https://systemslibrarian.github.io/crypto-lab-timing-sidechannel/)**

Generate a fresh hidden secret, choose the target (vulnerable or constant-time) and
the timing channel (live `performance.now()` or an idealised noise-free operation
count), then launch the attack and watch each character resolve in an animated bar
chart as the recovered string fills in — with a per-position "why this character won"
explanation. Section 2 lets you measure both implementations against your own demo
secret and guess, and sweep every matching-prefix length to plot the rising
vulnerable curve against the flat constant-time line. A one-click "run all four
modes" board proves the same secret is recovered only when the implementation leaks,
and that the idealised channel matches the live one in shape. Controls include the
target implementation, the timing channel, the number of measurements per byte, and a
"New secret" button. There is no encrypt/decrypt — the demo is about how a comparison
leaks, not about a cipher.

## Key lifecycle walkthrough

After “Why constant-time is hard,” a four-stage prediction/reveal exercise follows private-key decoding/import, the primitive, encoding/export, and error handling. It distinguishes repeated observations of the same fixed encoded length from disclosure of additional secret bits.

Source: Billy Bob Brumley, [SoK: The Constant Time Model](https://www.usenix.org/conference/woot26/presentation/brumley), WOOT 2026 (August). The paper’s key-loading result motivates the boundary; the walkthrough is conceptual, not an implementation of its attack or evidence of key recovery or a browser vulnerability.

## How the Demo Is Constructed

Two choices shape what "recovered from timing alone" means here, and the page states
both:

- **Per-byte work is amplified, not faked.** Each comparator runs a small real mixing
  loop per byte examined, so examining one byte costs enough to clear a post-Spectre
  browser timer when looped. The leak comes entirely from *how many* bytes each
  comparator examines; the amplification only lifts that difference above the clock's
  resolution. The sweep table's "bytes examined" column is derived from the control
  flow with no timer at all, so you can check the timed curve against the noise-free
  count.
- **A trailing delimiter makes the last byte leak.** A bare early-exit compare does not
  leak its final character — right or wrong, it stops at the full width. The oracle
  appends a fixed sentinel to the secret and to every guess, the way real framed and
  length-prefixed formats do, so the correct final character has one more matching byte
  to extend into. Without it the attack recovers all but the last character.

## Challenge: recover the secret from the number of examined bytes

The [Challenge](https://systemslibrarian.github.io/crypto-lab-timing-sidechannel/#challenge) asks students
to write the attack themselves, in Python, on the page or on their own computer. Every game makes a new
random secret of 12 characters. Each character is one of 38.

- **The program receives** the length and the alphabet. It may send 456 guesses (12 × 38). For each guess
  it receives the number of bytes that the comparison examined. The number comes from this lab's own
  `makeIdealOracle()`, the idealised channel of Section 3. It is counted. No clock and no network takes part.
- **The program returns** the whole secret as text.
- **A game is won** when all 12 characters are right.

| Exercise | What the student finds out | Predicted result |
| --- | --- | --- |
| Early-exit comparison | Only the right character lets the comparison go on to the next byte. So the program can find one position after another, each with at most 38 measurements. | 100%, with 234 measurements on average and never more than 456. |
| Constant-time comparison | The count is 13 for every guess, so it says nothing about the secret. | 0%. One guess is right in 1 of about 9 × 10¹⁸ games. No program can do better. |

A full search has 38¹² secrets to try, about 9 × 10¹⁸. The result shows how many guesses the program
measured, so that students can compare the two numbers. The game says nothing about noise. Section 3 with the
live timer shows why a real attacker must repeat each measurement.

The take-home kit in [`python/`](python/README.md) plays the same games without a browser. It needs Python
3.10 or newer and nothing else:

```bash
python3 python/run_game.py python/starters/early_exit.py
```

The kit has its own Python version of both comparisons. The expected counts in
`python/fixtures/secret-recovery.json` were made with outside tools: GNU `cmp` reports the first byte that
differs, and `wc` counts the bytes of a complete comparison. The page and the kit must both reproduce them.

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-timing-sidechannel
cd crypto-lab-timing-sidechannel
npm install
npm run dev
```

There are no environment variables. `npm test` runs the tests of the Python kit, the Vitest suite
(comparison primitives, the recovery engine against deterministic oracles, statistics, the rules of the
Challenge, and a happy-dom + axe UI integration test) and the test of the publishing script;
`npm run build` type-checks and produces `dist/`.

## Build & Verify

```bash
npm run lint
npm test                          # the 11 tests of the Python kit, the 54 Vitest tests and the publishing test
npm run test:python               # only the tests of the Python kit; needs Python 3.10 or newer
npm run build
npm run test:a11y                 # all browser tests: accessibility, claims, key lifecycle and the Challenge
npm run test:challenge-mutations  # puts 65 deliberate mistakes into the Challenge; the tests must catch each one
```

The rules of the Challenge are in `src/challenge/secret-recovery.ts`, and its panel is in
`src/student-challenge.ts`.

## Part of the Crypto-Lab Suite

> One of the live browser demos at
> [systemslibrarian.github.io/crypto-lab](https://systemslibrarian.github.io/crypto-lab/)
> — spanning Atbash (600 BCE) through NIST FIPS 203/204/205 (2024).

## Publishing

`npm run deploy` requests the existing `deploy.yml` workflow for the current remote `main`. That workflow runs this lab's verification gates before publishing its Pages artifact. A successful request means the run was queued; check the workflow and public site separately to confirm publication. GitHub CLI authentication and workflow-dispatch access are required. Local `dist` files are not uploaded by this command.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original timing-attack paper.** Paul C. Kocher. Timing Attacks on Implementations of Diffie-Hellman, RSA, DSS, and Other Systems. Advances in Cryptology – CRYPTO ’96, Springer, 1996, pp. 104-113. [doi:10.1007/3-540-68697-5_9](https://doi.org/10.1007/3-540-68697-5_9). Timing attacks on implementations of Diffie-Hellman, RSA, DSS and other systems; the Kocher (1996) RSA and Diffie-Hellman timing attacks that Section 1 names first among the real attacks of this shape.
- **Measuring small time differences through noise.** Scott A. Crosby, Dan S. Wallach, Rudolf H. Riedi. Opportunities and Limits of Remote Timing Attacks. ACM Transactions on Information and System Security 12(3), 2009. [doi:10.1145/1455526.1455530](https://doi.org/10.1145/1455526.1455530). Measures how precisely an attacker can time a server through network jitter and designs filters that resolve 15-100 microseconds across the Internet and 100 ns on a local network; the same problem that Section 3 meets with more measurements per byte.
- **Lucky Thirteen timing attack on TLS.** Nadhem J. AlFardan, Kenneth G. Paterson. Lucky Thirteen: Breaking the TLS and DTLS Record Protocols. 2013 IEEE Symposium on Security and Privacy, 2013, pp. 526-540. [doi:10.1109/sp.2013.42](https://doi.org/10.1109/sp.2013.42). Distinguishing and plaintext-recovery attacks on TLS and DTLS from a delicate timing analysis of decryption processing, shown in realistic networks against implementations including OpenSSL; the Lucky Thirteen attack that Section 1 names.
- **Compilers breaking constant-time code.** Moritz Schneider, Daniele Lain, Ivan Puddu, Nicolas Dutly, Srdjan Čapkun. Breaking Bad: How Compilers Break Constant-Time Implementations. Proceedings of the 20th ACM Asia Conference on Computer and Communications Security (ASIA CCS 2025), 2025, pp. 1690-1706. [doi:10.1145/3708821.3733909](https://doi.org/10.1145/3708821.3733909). A large study, on 44,604 targets across six CPU architectures, of how compiler optimisations turn the constant-time source patterns of hardened cryptographic libraries into secret-dependent operations; the risk that Section 4 calls “the compiler fights you”.
- **Timing leaks from JIT compilation.** Tegan Brennan, Nicolás Rosner, Tevfik Bultan. JIT Leaks: Inducing Timing Side Channels through Just-In-Time Compilation. 2020 IEEE Symposium on Security and Privacy, 2020, pp. 1207-1222. [doi:10.1109/sp40000.2020.00007](https://doi.org/10.1109/sp40000.2020.00007). Shows that just-in-time compilation can introduce timing side channels, evaluated on the Java HotSpot VM and Google's V8 JavaScript engine, with examples observable over the Internet; why the page calls its constant-time comparator a source-level pattern, not an engine-level guarantee.
- **Constant-time implementation verification.** José Bacelar Almeida, Manuel Barbosa, Gilles Barthe, François Dupressoir, Michael Emmi. Verifying Constant-Time Implementations. 25th USENIX Security Symposium, 2016, pp. 53-70. [Official proceedings entry](https://www.usenix.org/conference/usenixsecurity16/technical-sessions/presentation/almeida). The published defensive verification method for constant-time software implementations.

<!-- END GENERATED FURTHER READING -->

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Timing Oracle](https://systemslibrarian.github.io/crypto-lab-timing-oracle/)
- [Padding Oracle](https://systemslibrarian.github.io/crypto-lab-padding-oracle/)
- [KyberSlash](https://systemslibrarian.github.io/crypto-lab-kyberslash/)
- [HQC Timing](https://systemslibrarian.github.io/crypto-lab-hqc-timing/)

<!-- END GENERATED RELATED DEMOS -->

The page and these two lists share `src/reading.json` and `src/related.json`. Run `npm run reading:write` in the application directory after editing either; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

---

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
