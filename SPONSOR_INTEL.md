# Sponsor intel

## pm-AMM (PREDICT)
- Program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` on devnet and mainnet. Devnet mUSDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`.
- `initialize_market` and `initialize_group_market`: the authority signs and pays for every init. Duration above 300 seconds.
- `attach_leg_to_group`: leg end time equals group end time; seed prices are uniform.
- `resolve_group`: authority only, after end time. `resolve_group_leg` is a permissionless cascade.
- Swap fee 2%, split between the protocol and the market creator. Our authority PDA is the creator.
- Liquidity follows L_eff = L0 * sqrt(T - t); stored reserves are stale until rescaled.
- SDK `@pm-amm/sdk` 0.2.0. Docs: predict-pm-amm.dev, paper at paradigm.xyz/2024/11/pm-amm.

## Jupiter Perps
- Program `PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu`. Custody accounts carry `cumulative_interest_rate`, which bills positions.
- Longs bill in the market asset's custody, shorts in USDC or USDT.
- JLP holders earn the borrow fees on the SOL, ETH and BTC markets.

## Infrastructure
- Helius RPC for mainnet reads.
