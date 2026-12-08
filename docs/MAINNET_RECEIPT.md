# Mainnet receipt

Label on screen: **mainnet receipt, settled by key, same math.**

One plain pm-AMM market on Solana mainnet, opened from our own wallet on the live Jupiter SOL borrow rate. It exists to show the same integer math running on a real market with real money, not only on a fork and on devnet.

| | |
| --- | --- |
| Market | [`8QuFjuzJcHouMpDFPdoTTzZaoZ1cUcznCXLrt8yEAX5j`](https://explorer.solana.com/address/8QuFjuzJcHouMpDFPdoTTzZaoZ1cUcznCXLrt8yEAX5j) |
| Question | Is the realized SOL borrow rate over the next ten minutes at or above 12.38% a year? The threshold is the live rate at the moment of opening, so the answer was open. |
| Collateral | USDC, bought with a few cents of SOL through Jupiter. A wrapped SOL market was ruled out because the pm-AMM protocol account for wrapped SOL does not exist on mainnet. |
| Seed and trade | 0.080000 USDC of liquidity, then 0.015000 USDC buying YES. |
| I_start | 1090816667, read from Jupiter's SOL custody account at 2026-12-08 09:28:43 UTC (slot 478941253) |
| I_end | 1090819146, read at 09:39:08 UTC (slot 478944189) |
| Realized | 1250 bps, 12.50% a year, rounded down. It is band 1, at or above the threshold, so the market resolved YES. |
| Recompute | The same subtraction and division, run again from the two stored indexes, gives 1250 bps and band 1: MATCH. The Receipts page runs it in the browser. |
| Claim | 0.027856 USDC paid to the wallet for the YES position. |
| Settled by | A key, with the same math the program runs. This is a plain market, so a key resolves it. The self-settling version is the window flow on devnet and on the fork. |

Transactions: [create](https://explorer.solana.com/tx/43y9fiJsFMcc3ZVyn3iqFZEDzJMRVZC4ARwhyLJT4mqMiESFREC7CHL9UPp3YW6pnPaAVeFrr761qxxJCpX72gv5), [seed](https://explorer.solana.com/tx/KWAjz68PRNywZwnBtkeCMmTari99dnaAEr9hQchjRGADCwNKjUb2iwEdZys643uWC4mhKpRmohX21dcE9VqSvS2), [buy](https://explorer.solana.com/tx/2MqdMs6BDuVo6GnTUxYx2o67E9dnGcBhx9Cv4nV8pPrv1es5MefKTWKGBL9w6rHxnHDaNfxocvTpwbefh7u2X35P), [resolve](https://explorer.solana.com/tx/2PqbW8uTbbYyJ8sLYjw6HkmhUYfYBehTGn3CDgZWxPusyhLXKCPpGBAhHa69BtuWQvc4zPugBq4bmks1QjhNLamf), [claim](https://explorer.solana.com/tx/yn9PUuSQbqy95UM4Tgdje4k9msFUCGV8iMnRFNko6fuEQj86ovXdmpzuybKPe1NeY8uEaivnnSfpfxPn3Qt1XAp).

## What it cost

About 0.0384 SOL for the market, its token accounts and the trade, plus the SOL swapped to USDC and a few thousand lamports of fees. Creating a pm-AMM market on mainnet costs about 0.034 SOL in rent and fees, measured from four recent mainnet `InitializeMarket` transactions (0.0340, 0.0340, 0.0340 and 0.0354 SOL), against 0.027 SOL on devnet.

## How the wallet was funded

A new throwaway Solana wallet received SOL bridged from Base through Relay: 3 USDC and a small amount of ETH on Base, three bridge transactions, about 0.05 SOL in all. The bridge cost was about 2.5% on the larger transfers. Keys are throwaway and kept out of the repository.

## Reproduce

`scripts/mainnet/receipt.ts create` opens the market and `scripts/mainnet/receipt.ts settle` settles it after expiry. `dry` simulates without spending. The output is `data/mainnet-receipt.json`, which feeds `docs/FACTS.json` and the Receipts page.
