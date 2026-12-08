<div align="center">

<img src="docs/assets/logo.svg" width="84" alt="Demurrage logo" />

# Demurrage

**Put a ceiling on your Jupiter perp borrow bill. The market that pays you settles itself from the same number that charged you.**

[![Live demo](https://img.shields.io/badge/live%20demo-demurrage--tau.vercel.app-6B2EE6?style=for-the-badge)](https://demurrage-tau.vercel.app)
[![CI](https://img.shields.io/github/actions/workflow/status/0xkinno/demurrage/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/0xkinno/demurrage/actions/workflows/ci.yml)

![Solana](https://img.shields.io/badge/Solana-16121F?logo=solana&logoColor=FF6A1F)
![Anchor](https://img.shields.io/badge/Anchor-program-16121F)
![pm-AMM](https://img.shields.io/badge/PREDICT-pm--AMM-6B2EE6)
![License](https://img.shields.io/badge/license-MIT-E6E2F3?labelColor=16121F)

<img src="docs/screens/banner.png" alt="Demurrage: a cargo ship at a night berth under a ceiling line, with the headline Put a ceiling on your borrow bill" width="100%" />

</div>

---

## Links

| | |
| --- | --- |
| Live app | https://demurrage-tau.vercel.app |
| For judges | https://demurrage-tau.vercel.app/judge (sixty seconds, six steps) |
| Pitch video | [2:50 walkthrough with voice-over](https://youtu.be/DkAuIeZT3wU) |
| Technical video | [60 second walkthrough](https://youtu.be/isRPXHGBkxI) |
| Program on devnet | [`Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC`](https://explorer.solana.com/address/Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC?cluster=devnet) |
| Mainnet receipt | [`8QuFjuz...AX5j`](https://explorer.solana.com/address/8QuFjuzJcHouMpDFPdoTTzZaoZ1cUcznCXLrt8yEAX5j), a pm-AMM market on the SOL borrow rate, settled by key with the same math, details in [`docs/MAINNET_RECEIPT.md`](docs/MAINNET_RECEIPT.md) |
| Track | Main track, and Best use of the pm-AMM by PREDICT |
| Test it | [`TESTERS.md`](TESTERS.md), three steps, no real money |

## The moment

1. Monday: you open a 5x SOL long, 2,000 USD of collateral, a 10,000 USD position.
2. The chart barely moves all week.
3. At today's 12.35% a year the borrow fee is about 23.70 USD. If utilization spikes and the rate climbs to 45%, it is about 86.30 USD.
4. That fee comes out of your collateral, so your liquidation price walks toward you while the price sits still.
5. With Demurrage you bought the bands above 25% on Monday. The spike pays you, and the market settles itself from the same Jupiter number that charged you.

(Illustrative figures, the same formula the app uses.)

## The bill nobody can price

Hold a perp on Jupiter and you pay a borrow fee every hour. The rate is set by a utilization curve, it moves with the pool, and it is taken out of your collateral. So while the chart sits still, your liquidation price walks toward you.

Here is the arithmetic on a 10,000 USD position (illustrative figures, same formula the app uses):

| Rate | One week of borrow fee |
| --- | --- |
| 12.35% a year (SOL today) | about 23.70 USD |
| 45% a year (utilization spike) | about 86.30 USD |

You can see this bill on Jupiter. You could not, until now, cap it.

## What Demurrage does

Three moves, one number.

1. **Read your bill.** Paste any address. The app decodes each Jupiter position from its raw account bytes and shows what you paid, what you pay now and the week ahead.
2. **Cap it.** A window is a pm-AMM group market. Every leg is a band of the annual borrow rate. Buy the bands above your ceiling, in one signature.
3. **Let it settle itself.** When the window ends, anyone presses Settle. An Anchor program reads Jupiter's own interest index twice, divides, and resolves the group by CPI. Nobody decides who won, because the program's PDA is the pm-AMM authority.

> The account that bills you also settles you. `size x (I_end - I_start) / 1e9` is your bill, and the same subtraction is the settlement rate. The gap between what pays and what hurts is zero by construction.

## A look around

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screens/shot-bill.png" alt="Your bill: a live Jupiter position with the fee matched to Jupiter's own number" /><br /><sub><b>Your bill.</b> A real position, decoded from raw bytes. The fee matches Jupiter's to the cent.</sub></td>
    <td width="50%" valign="top"><img src="docs/screens/shot-windows.png" alt="Windows: pm-AMM group markets on the SOL borrow rate with live band prices" /><br /><sub><b>Windows.</b> One pm-AMM group per window. Band prices always sum to one.</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/screens/shot-window.png" alt="A settled window with the Rule card and in-browser recompute" /><br /><sub><b>Receipt.</b> The Rule card and a browser recompute from the stored index bytes.</sub></td>
    <td width="50%" valign="top"><img src="docs/screens/shot-proof.png" alt="Proof page with generated numbers" /><br /><sub><b>Proof.</b> Every number is generated from the repository, none typed by hand.</sub></td>
  </tr>
</table>

## Why it can be a real product

- **A real user and a real problem.** Perp holders pay a borrow fee they cannot hedge. JLP holders earn that fee and are naturally on the other side, so a market has two willing sides from day one.
- **A reason it lives on Solana.** Settlement is one transaction: Jupiter's custody account goes in, a pm-AMM resolve CPI comes out. That composition needs both programs on one chain with public account state.
- **One wedge.** One index (Jupiter's borrow rate), one product (a ceiling), one gesture (Cap it).

## How settlement works

```mermaid
flowchart LR
  J["Jupiter custody account<br/>cumulative_interest_rate"] --> D["Demurrage program<br/>reads twice, divides"]
  D -->|"CPI resolve_group<br/>PDA signs"| P["pm-AMM group market<br/>one leg per rate band"]
  T["Trader buys bands above the ceiling"] --> P
  L["JLP holder deposits liquidity"] --> P
  P -->|"winning band pays 1 for 1"| T
```

```mermaid
sequenceDiagram
  participant W as Window opens
  participant M as Market (pm-AMM)
  participant K as Anyone
  participant D as Demurrage
  participant J as Jupiter custody
  W->>D: read I_start, create group and legs by CPI
  M-->>M: trade bands for the window
  K->>D: settle after expiry
  D->>J: read I_end
  D->>M: resolve_group(winning band), PDA signs
  M-->>K: claim_winnings
```

### The Rule card

Every window page shows this, so nothing is hidden.

- Realized rate: `R = (I_end - I_start) x 10,000 x 31,536,000 / (1e9 x (t_settle - t_start))`, annual basis points, rounded down.
- Bands are half-open: `[edge_i, edge_i+1)`. A rate exactly on an edge belongs to the higher band.
- Account read: the Jupiter custody account of the collateral asset. `cumulative_interest_rate` is a u128 at byte 262, `last_update` an i64 at byte 278.
- Each window page also shows a live line: "if it settled now: band N".

## Proof, not promises

| Claim | Where it runs | Evidence |
| --- | --- | --- |
| Our fee equals Jupiter's bill | Live Jupiter positions, read only | `docs/FACTS.json`, golden section |
| The program resolves a real pm-AMM group by CPI | Fork with the real pm-AMM and Metaplex binaries | `scripts/fork/fork.test.ts` |
| The program reads real Jupiter custody bytes | Fork with the live SOL custody account | fork test "live bytes" |
| Windows open, trade, settle and pay out | Devnet rehearsal, index copied from the Jupiter custody by a recorder | `data/devnet-rehearsal.json`, `/receipts` |
| Anyone can settle | Settled by an outsider key and by a crank key | `/receipts` |
| Every settlement recomputes in your browser | Receipts page | Recompute button |

Program: devnet, and a fork against real Jupiter and pm-AMM bytes.

Generated by `scripts/facts.ts` and `scripts/render-docs.ts` from the repository. Never typed:

<!-- facts:start -->
- Live Jupiter positions checked against Jupiter's own fee: 6. Largest difference: 0.000009 USD.
- Fork sweep with real binaries: 4 of 4 bands settled to the expected band and paid the winning side. Resolver keys used: 0.
- Settle transaction: 424 bytes, 31251 compute units.
- Program size: 253336 bytes (SBF v3). Rent exempt minimum: 1.766 SOL. A four-band window costs 0.166 SOL.
- Jupiter index recorder: 118 readings, 85 distinct updates, gaps 2 to 78 seconds (median 27).
- Devnet program Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC: 12 windows opened, 8 settled, 8 of 8 recomputed from raw index bytes and matching. Non-PDA resolver authorities: 0. Rehearsal: index copied from mainnet.
- Chain activity on our markets since 2026-12-08: 25 trades, 72.3 mUSDC of volume, 1.446 mUSDC of swap fees, 1840 mUSDC of liquidity written, 3 claims. Wallets other than ours: 0.
- A cap that paid: 2 of 3 short rehearsal windows settled in a band above 0 and paid the trader, 14.225815 mUSDC claimed in total, every window settled by an outsider key.
- Mainnet receipt: one pm-AMM market on the SOL borrow rate, settled by key with the same math at 1250 bps (band 1), recompute MATCH. Market 8QuFjuzJcHouMpDFPdoTTzZaoZ1cUcznCXLrt8yEAX5j.
- Lookup table: 2 band buys in one transaction, 412 bytes with the table against 934 bytes without, 1236418 compute units.
- Replay of the recorded SOL index: 5205 windows of 330 seconds or more over 40 minutes, realized rate 1240 to 1246 bps, band counts 5205 / 0 / 0 / 0.
- Commits: 23, authors: 0xkinno.
<!-- facts:end -->

## Mainnet receipt

One plain pm-AMM market on Solana mainnet, from our own wallet, on the live SOL borrow rate. Threshold: the rate at opening, 12.38% a year. Ten minutes later Jupiter's custody index gave 12.50%, a key settled the market with the same integer math the program uses, YES won, and the wallet claimed 0.027856 USDC. Recompute: MATCH. The wallet was funded through Relay from Base, and the market cost about 0.038 SOL to create and trade. Full detail, transactions and costs: [`docs/MAINNET_RECEIPT.md`](docs/MAINNET_RECEIPT.md), and the Receipts page runs the recompute in your browser.

## What is true, and where it comes from

| Statement | Source |
| --- | --- |
| Borrow fees accrue continuously on the full position size, without compounding, and are taken from collateral | [Jupiter perps fees](https://hub.jup.ag/docs/perps/fees) |
| JLP holders receive 75% of all fees generated by the JLP markets, borrow fees included | [Jupiter JLP](https://hub.jup.ag/docs/jlp/) |
| Jupiter perps carried about 44 million USD of open interest on 8 December 2026 | [DefiLlama, open interest, read 8 Dec 2026](https://defillama.com/protocol/jupiter-perpetual-exchange) |
| There is demand for trading a rate directly: Pendle built Boros, an order-book market for interest and funding rate swaps | [Boros documentation](https://docs.pendle.finance/boros) |
| Interest rate caps are an old, large product in traditional finance, sold to borrowers who want a ceiling | [Interest rate cap and floor](https://en.wikipedia.org/wiki/Interest_rate_cap_and_floor), and the scale of the interest rate derivatives market in the [BIS statistics](https://www.bis.org/statistics/derstats.htm) |

## Explore in 2 minutes

1. Open **Your bill**. A public Jupiter position is already loaded. Paste your own address to replace it.
2. Press **Try it free**. A throwaway wallet, free test dollars and one buy above a ceiling.
3. Open **Windows** and pick a short window. The label says what it is: bands set around the live rate.
4. When it ends, press **Settle** from any wallet.
5. Open **Receipts** and press **Recompute**. MATCH means your browser got the same band as the program.
6. Press **Tour** at the top right for the same walk with captions.

## What is real, and how real

| Path | What runs | Status |
| --- | --- | --- |
| Mainnet read | Your bill, the live index and the five custodies, read from Jupiter's accounts | live |
| Fork | Our program against the real pm-AMM and Metaplex binaries and Jupiter's real SOL custody bytes | verified, 4 of 4 bands plus live bytes |
| Devnet rehearsal | Windows that open, trade, settle and pay, index copied from mainnet by a recorder | running, crank every 30 minutes |
| Mainnet receipt | One plain pm-AMM market on the SOL borrow rate, our wallet, settled by a key with the same math | settled, see the proof block |
| Designed | The JupiterCustody mode reads Jupiter's custody account inside the settle transaction | proven on the fork |

## Findings

- **The rate sits on the flat part of the curve.** SOL utilization is near 7.5% and the annual rate about 12.35%. The kink is at 80%. A cap has value when the pool moves, and today it does not move much.
- **The fee matches.** Our fee equals Jupiter's own on 6 live positions to within 9 millionths of a dollar.
- **The index updates unevenly.** Updates arrive every 2 to 78 seconds, median 27. A window is settled from the index read at the end, so a stale last update shows up as a gap, and the program refuses to settle on an index that went backwards.
- **pm-AMM needs room.** `deposit_liquidity` needed about 1.4 million compute units on devnet, so the scripts set the limit to 1.4M.
- **Thin seeds refuse big tickets.** A 10 mUSDC buy on the top leg of a 50 mUSDC seed returned `InsufficientVault`, and the first buys right after a seed can be refused until the market settles its accrual. Ticket size follows liquidity.
- **The USDC custody moves most.** Over six minute windows its realized index growth spread across about a hundred bps while SOL, ETH and BTC stayed within two. Its realized growth ran near 5% a year against about 1.2% from the curve formula, which is why the short windows below use it.
- **A cap paid.** See the proof block: short windows on the USDC index, edges set around the live rate, a buy above the ceiling, an outsider key settling, and the claim paying out.

## Why the pm-AMM

A cap is a time-bounded digital payout. pm-AMM liquidity follows `L_eff = L0 x sqrt(T - t)` with uniform loss-versus-rebalancing, so the pool keeps quoting through the window, which is exactly when a holder needs it. Group markets turn rate bands into one coherent categorical market whose prices sum to one. A subsidy-funded LMSR does not fit a thin new market, a constant-product pool misprices bounded outcomes, and an order book would be empty at this size.

The pm-AMM is the market, the liquidity and the settlement target here, not a side feature:

- Our program is the pm-AMM authority (a PDA). It creates every leg and the group by CPI and resolves the group by CPI from on-chain data.
- LPs deposit with `deposit_liquidity` from their own wallets. Traders `swap` and `claim_winnings`.
- The program moves no user funds.

## Extras that shipped

- **Share a cap.** A Solana Action at `/api/actions/cap` turns any window and band into a link a wallet can sign. A buy through it was confirmed on devnet.
- **Lookup table.** Two band buys fit one transaction with an address lookup table (numbers above).
- **Five indexes.** The same program takes the SOL, ETH, BTC, USDC and USDT custodies. The recorder mirrors all five.
- **Replay.** `scripts/backtest.ts` replays recorded index readings through the band logic.

## Under the hood

```
programs/demurrage   Anchor program: index math, open_window, add_leg, settle, cascade, mirror_update
packages/core        Index math, bands, cap planner, pm-AMM quote port (0 bps error against the real binary)
packages/jupiter     Custody and position decoders from raw account bytes
packages/client      Instruction builders, PDAs, account decoders
apps/web             Next.js app, Lightweight Charts, framer-motion
scripts              Fork tests, devnet recorder, rehearsal, settle crank, facts generator
docs                 Facts, proof, evidence
```

Infrastructure: every chain read in the app, on mainnet and devnet, goes through Helius RPC behind our own server proxy, so the key never reaches the browser.

Two modes, one program: `JupiterCustody` reads Jupiter's account directly, `IndexMirror` reads a recorder's copy of it. Devnet uses the mirror and every devnet screen says so: "Rehearsal on devnet: index copied from mainnet."

## Run it

```bash
pnpm install
pnpm --filter @demurrage/core test
pnpm --filter @demurrage/scripts test:fork
pnpm --filter @demurrage/web dev
```

```bash
cargo build-sbf --manifest-path programs/demurrage/Cargo.toml
pnpm --filter @demurrage/scripts exec tsx devnet/record.ts 1 1 all
pnpm --filter @demurrage/scripts exec tsx devnet/rehearse.ts open
```

## Built during the hackathon

Everything here was written during the event: the program, the math packages, the fork suite, the app, the recorder and crank, the Solana Action and the docs. Open-source pieces used: Anchor, `@pm-amm/sdk`, `@solana/web3.js`, Next.js, framer-motion and Lightweight Charts.

## Honest limits

- A four-band window costs about 0.166 SOL in rent on the pm-AMM side, so windows are opened by whoever sells caps.
- The SOL custody sits near 7.5% utilization, on the flat part of its curve. SOL windows land in the lowest band until utilization rises, and the replay above shows exactly that. The short USDC windows exist to show a cap paying when the index moves.
- Beta markets carry no borrow fee, so the product targets the SOL, ETH and BTC markets.
- Tickets are limited by seed depth. A 10 mUSDC buy on the top leg failed on a thin seed while 2 and 5 mUSDC went through.

## License

MIT, by [0xkinno](https://github.com/0xkinno).
