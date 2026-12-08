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

## Devnet notes

- pm-AMM `deposit_liquidity` needs about 1.4M compute units on devnet; `swap` also exceeded 570k. The scripts set 1.4M for both.
- One 10 mUSDC buy on the top-priced leg returned `InsufficientVault`; 5 and 2 mUSDC buys succeeded. Thin seeds limit ticket size.
- The PREDICT faucet gives 1,000 mUSDC per wallet and then caps for 12 hours.
- Public devnet RPC stalled during the program upload; a dedicated RPC finished it.
- Rehearsal windows 0 and 1 were opened while the scripts were still being tuned and were settled by the crank key afterwards.
- Realized rates across the four windows: 12.33% to 12.43% a year, all in band 0. The SOL custody sits on the flat part of the curve.
