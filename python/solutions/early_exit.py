def recover(oracle) -> str:
    info = oracle.info()
    length, alphabet = info["length"], info["alphabet"]
    known = ""  # the characters that you have found so far

    for position in range(length):
        # Fill the places after the candidate. Every character of the alphabet is fine here.
        filler = alphabet[0] * (length - position - 1)

        for candidate in alphabet:
            examined = oracle.measure(known + candidate + filler)
            # The known characters match, so the comparison always reaches this position.
            # With a wrong candidate it stops here: it has examined position + 1 bytes.
            # Only the right candidate lets it go on, and then the count is higher.
            if examined > position + 1:
                known += candidate
                break

    return known
