# Findings

## Measured

- SOL custody utilization near 7.5%; annual rate about 12.35% (min 10%, target 35% at 80% utilization, max 150%).
- Program size 253,336 bytes (v3), 275,184 bytes (v0, used for the fork suite because the fork engine cannot load v3).
- Program rent about 1.77 SOL. Four-band window rent about 0.166 SOL.
- Fee accrual matches Jupiter's API fee on 6 live positions within 9 millionths of a dollar.
- Custody index updates arrive every 2 to 69 seconds (median 27).
- Seed prices in group markets are uniform: 10000 divided by leg count.
- Beta markets carry no borrow fee.
- pm-AMM fees accumulate in the authority PDA token account. Version 1 has no sweep instruction.

## Pre-registered questions

1. Does the program's rate equal Jupiter's bill? Yes, within rounding.
2. Can a PDA authority resolve a pm-AMM group? Yes, on a mainnet fork with the real binary.
3. Does the rate jump on SOL today? No. Utilization is far below the kink. Recorded, not hidden.
