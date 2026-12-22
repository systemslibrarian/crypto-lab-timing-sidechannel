def recover(oracle) -> str:
    info = oracle.info()
    length, alphabet = info["length"], info["alphabet"]

    # This time the constant-time comparison gives the count.
    guess = alphabet[0] * length
    print("guess:", guess, " bytes examined:", oracle.measure(guess))

    # TODO: run your program from the first exercise here, and print the counts that it receives.
    # What can these counts tell you about the secret?
    # For now this returns the first guess, and that is almost never the secret.
    return guess
