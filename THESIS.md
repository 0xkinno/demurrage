# Thesis

- Name: Demurrage
- Moment: see MOMENT.md
- Action: buy the bands above a ceiling in a pm-AMM group market. After expiry anyone presses Settle and the program reads Jupiter's index and resolves.
- Discovery: a borrow fee is the one perp risk whose truth already sits in one on-chain number, Jupiter's cumulative interest index. Two reads of it are the whole oracle.
- Proof: settlement basis 0 bps, resolver keys 0, every settlement recomputable in the browser from raw account bytes.

One sentence: Jupiter traders cap their borrow fee with a pm-AMM market that settles itself from the same on-chain number that bills them.
