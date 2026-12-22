def recover(oracle) -> str:
    info = oracle.info()
    length, alphabet = info["length"], info["alphabet"]
    print("length:", length, " alphabet:", alphabet)

    # Send a guess and look at the count of bytes that the comparison examined.
    guess = alphabet[0] * length
    print("guess:", guess, " bytes examined:", oracle.measure(guess))

    # TODO: use the counts to find the secret. One game allows 456 measurements.
    # For now this returns the first guess, and that is almost never the secret.
    return guess
