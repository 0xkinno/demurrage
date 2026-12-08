# Submission

**Name:** Demurrage

**One line:** Put a ceiling on your Jupiter perp borrow bill. The market settles itself from Jupiter's own custody number.

**Tracks:** Main track, and Best use of the pm-AMM by PREDICT.

**Live demo:** https://demurrage-tau.vercel.app

**For judges:** https://demurrage-tau.vercel.app/judge

**Repository:** https://github.com/0xkinno/demurrage

**Pitch video:** https://youtu.be/DkAuIeZT3wU (2:50, voiced walkthrough).
**Technical video:** https://youtu.be/isRPXHGBkxI (60 seconds).

## What it is

Group markets on the PREDICT pm-AMM whose legs are bands of the realized Jupiter borrow rate. An Anchor program owns the pm-AMM authority as a PDA, reads Jupiter's custody account and resolves the group by CPI. Anyone can trigger settlement. The bill and the settlement are the same subtraction on the same account: `size x (I_end - I_start) / 1e9`.

## Proof

All figures are generated into `docs/FACTS.json` by `scripts/facts.ts`.

- Zero basis: 6 live Jupiter positions, our fee within 9 millionths of a dollar of Jupiter's.
- Fork with the real pm-AMM, Metaplex and Jupiter custody bytes: open window, add legs, trade, settle, cascade, claim. All four bands verified, plus a window on untouched live bytes. Resolver keys used: 0.
- Devnet program `Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC`, index copied from mainnet by a recorder, a crank settles every 30 minutes. Every devnet screen is labelled "Rehearsal on devnet: index copied from mainnet."
- A cap that paid, on real data: three short USDC windows (8 minutes, edges set around the live rate) settled at 506, 495 and 512 bps, in bands 3, 1 and 2. The trader held the top two bands and was paid on two of the three, 14.225815 mUSDC in total. An outsider key settled all three. Signatures are in `data/devnet-rehearsal.json` and on the Proof page.
- Mainnet receipt: one pm-AMM market on the SOL borrow rate from our wallet, threshold 12.38%, realized 12.50%, YES won, 0.027856 USDC claimed, recompute MATCH. Market `8QuFjuzJcHouMpDFPdoTTzZaoZ1cUcznCXLrt8yEAX5j`. Detail in `docs/MAINNET_RECEIPT.md`.
- Judge pages (`/app`, `/windows`, `/receipts`, `/judge`, `/proof`) are server rendered, so the raw HTML already holds real rows. Checked on the live URL with JavaScript on and off at 390, 820 and 1440 wide.
- Chain activity counter on `/proof` and in the README: trades, volume, fees and wallets other than ours, counted from the chain since the first deploy. Testers use `TESTERS.md`.

## Scope

Windows open, trade, settle and pay out on devnet, and the settlement path is verified on a fork against the real pm-AMM, Metaplex and Jupiter custody account bytes. The mainnet receipt runs the same math on a real pm-AMM market. Jupiter reads in the app are live.

## Video timestamps (the guided tour recording, `docs/video/tour.webm`, 50 seconds)

| Time | Step | What is on screen |
| --- | --- | --- |
| 0:02 | 1. The bill | A real Jupiter position, our fee next to Jupiter's, MATCH |
| 0:10 | 2. Cap it | Windows, bands and prices |
| 0:17 | 3. The window | The band card and the short-window label |
| 0:25 | 4. Anyone settles | A settled window, the band that won |
| 0:33 | 5. Recompute: MATCH | The browser redoes the math |
| 0:41 | 6. Proof | Generated numbers, resolver key count |

The live walk for the voiced video: Your bill, Try it free, a short window, Settle, Receipts and Recompute, the mainnet receipt card, Proof.
