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
- Mainnet fork sweep: 4 of 4 bands settled to the expected band and paid the winning side. Resolver keys used: 0.
- Settle transaction: 424 bytes, 31251 compute units.
- Program size: 253336 bytes (SBF v3). Rent exempt minimum: 1.766 SOL. A four-band window costs 0.166 SOL.
- Jupiter index recorder: 118 readings, 85 distinct updates, gaps 2 to 78 seconds (median 27).
- Devnet program Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC: 4 windows opened, 4 settled, 4 of 4 recomputed from raw index bytes and matching. Non-PDA resolver authorities: 0. Rehearsal: index copied from mainnet.
- Commits: 10, authors: 0xkinno.
<!-- facts:end -->
