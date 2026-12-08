# SDK surface

`@pm-amm/sdk` 0.2.0 calls used: market and group PDAs, `initialize_group_market`, `initialize_market`, `attach_leg_to_group`, `resolve_group`, `resolve_group_leg`, `swap`, `deposit_liquidity`, `claim_winnings`, `redeem_pair`.
The first four run inside our program by CPI with the authority PDA signing. The rest run from user wallets.
Notes: the package is CommonJS, so scripts load it with `createRequire`. u128 values decode by byte offset, not BN `toString`.
