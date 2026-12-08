# Proof

| Check | Result | Source |
| --- | --- | --- |
| Rust and TS index math agree | unit tests in both | `packages/core`, `programs/demurrage/src/index.rs` |
| Fee vs Jupiter on live positions | see generated numbers | `data/golden_probe.json` |
| Fork: four-band sweep | see generated numbers | `data/fork-results.json` |
| Quote port vs real binary | 0 bps error | fork test |
| Settle cost | see generated numbers | `docs/FACTS.json` |

Generated numbers (`scripts/render-docs.ts`):

<!-- facts:start -->
- Live Jupiter positions checked against Jupiter's own fee: 6. Largest difference: 0.000009 USD.
- Fork sweep with real binaries: 4 of 4 bands settled to the expected band and paid the winning side. Resolver keys used: 0.
- Settle transaction: 424 bytes, 31251 compute units.
- Program size: 253336 bytes (SBF v3). Rent exempt minimum: 1.766 SOL. A four-band window costs 0.166 SOL.
- Jupiter index recorder: 118 readings, 85 distinct updates, gaps 2 to 78 seconds (median 27).
- Devnet program Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC: 10 windows opened, 8 settled, 8 of 8 recomputed from raw index bytes and matching. Non-PDA resolver authorities: 0. Rehearsal: index copied from mainnet.
- Chain activity on our markets since 2026-12-08: 21 trades, 64.3 mUSDC of volume, 1.286 mUSDC of swap fees, 1520 mUSDC of liquidity written, 3 claims. Wallets other than ours: 0.
- A cap that paid: 2 of 3 short rehearsal windows settled in a band above 0 and paid the trader, 14.225815 mUSDC claimed in total, every window settled by an outsider key.
- Mainnet receipt: one pm-AMM market on the SOL borrow rate, settled by key with the same math at 1250 bps (band 1), recompute MATCH. Market 8QuFjuzJcHouMpDFPdoTTzZaoZ1cUcznCXLrt8yEAX5j.
- Lookup table: 2 band buys in one transaction, 412 bytes with the table against 934 bytes without, 1236418 compute units.
- Replay of the recorded SOL index: 5205 windows of 330 seconds or more over 40 minutes, realized rate 1240 to 1246 bps, band counts 5205 / 0 / 0 / 0.
- Commits: 20, authors: 0xkinno.
<!-- facts:end -->
