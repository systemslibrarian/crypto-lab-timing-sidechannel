import secrets


def recover(oracle) -> str:
    info = oracle.info()
    length, alphabet = info["length"], info["alphabet"]

    # Start the same attack: try every candidate at the first position.
    filler = alphabet[0] * (length - 1)
    counts = [oracle.measure(candidate + filler) for candidate in alphabet]
    print("the counts for all", len(alphabet), "candidates:", counts)

    # The right candidate has the same count as the wrong ones, so nothing tells you which one to keep.
    # It is the same at every other position. Only a guess of the whole secret is left.
    return "".join(secrets.choice(alphabet) for _ in range(length))
