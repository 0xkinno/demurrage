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
2. Can a PDA authority resolve a pm-AMM group? Yes, on a fork with the real binary.
3. Does the rate jump on SOL today? No. Utilization is far below the kink. Recorded, not hidden.

## Devnet notes

- pm-AMM `deposit_liquidity` needs about 1.4M compute units on devnet; `swap` also exceeded 570k. The scripts set 1.4M for both.
- One 10 mUSDC buy on the top-priced leg returned `InsufficientVault`; 5 and 2 mUSDC buys succeeded. Thin seeds limit ticket size.
- The PREDICT faucet gives 1,000 mUSDC per wallet and then caps for 12 hours.
- Public devnet RPC stalled during the program upload; a dedicated RPC finished it.
- Rehearsal windows 0 and 1 were opened while the scripts were still being tuned and were settled by the crank key afterwards.
- Realized rates across the four windows: 12.33% to 12.43% a year, all in band 0. The SOL custody sits on the flat part of the curve.

## Audit round, 8 December

- Five-custody sample, 16 minutes, read only (`scripts/sample-rates.ts`, `data/rate-samples.jsonl`): over six minute windows the realized index growth spread was SOL 0.9 bps, ETH 1.3, BTC 1.7, USDT 0.9 and USDC 102. The USDC custody moves most, so the short windows use it.
- USDC realized growth ran near 5% a year while the curve formula gives about 1.2% at 12.7% utilization. Cause not established. The bill's fee already paid is unaffected (it is index minus snapshot); the forward projection for USDC-billed positions is flagged on screen.
- Three short USDC windows (edges 480/490/500, 490/500/510, 500/510/520 bps, 8 minutes) settled at 506, 495 and 512 bps: bands 3, 1 and 2. The trader held the top two bands in each and was paid on two of the three. An outsider key settled all three.
- Right after the seed deposits the first swap can return `InsufficientVault`; waiting 20 seconds and retrying succeeded. Cause not established.
- A plain pm-AMM market on mainnet costs about 0.034 SOL to create (four recent mainnet `InitializeMarket` transactions: 0.0340, 0.0340, 0.0340, 0.0354), against 0.027 SOL on devnet, plus 0.002 SOL per token account.
- Mainnet pm-AMM swaps need the protocol DAO's token account for the collateral mint. It exists for USDC and not for wrapped SOL, so the mainnet receipt uses USDC.
