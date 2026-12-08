# Tasks

## P0: the complete product slice
- [x] Repo, authorship guard, CI skeleton, Vercel deploy at final URL (https://demurrage-tau.vercel.app)
- [x] Reference material studied; RULES_EXTRACT, LANE_MAP, SPONSOR_INTEL, MOMENT, THESIS written
- [x] FINDINGS questions pre-registered and committed
- [x] packages/jupiter: custody and position decoders; golden fee test against live positions
- [x] packages/core: index math, bands, cap sizing, pm-AMM quote port, tests
- [x] Program: config, authority, open_window, add_leg, settle, cascade, mirror_update, pause; all refusals
- [x] Mainnet-fork suite green (real pm-AMM binary, live custody bytes, band sweep, refusals)
- [x] Program deployed to devnet; config in IndexMirror mode; recorder script
- [x] Web: Your bill, Windows, window page with ticket, settle, claim, receipts with Recompute
- [x] Devnet rehearsal: window opened, bought, settled by an outsider key, claimed (signatures in `data/devnet-rehearsal.json`)
- [x] scripts/facts to docs/FACTS.json; /proof; check-live script

## P1: judge experience and presentation
- [x] DESIGN.md, landing page, all pages styled
- [x] Playwright at six viewports, axe clean, console clean, test-wallet flow exercised
- [x] /judge walk
- [x] JLP Write caps flow (deposit_liquidity)
- [x] README, EVIDENCE, PROOF, PROGRESS, MILESTONES, SDK_SURFACE, RISK
- [x] Pitch video recorded and uploaded: https://youtu.be/DkAuIeZT3wU
- [x] SUBMISSION_SOLANA.md, THREAD.md
- [x] Red team pass on the deployed URL

## P2
- [x] Address lookup table for multi-leg buys
- [x] Solana Action for sharing a cap
- [x] Second index adapter (five custodies recorded)
- [x] Backtest
- [ ] Freeze: tag the submitted commit, never redeploy over the submitted URL

## Audit fixes before the video
- [x] 1. A cap pays on real data: tight short windows, a band above the ceiling wins, claim pays, receipt recorded
- [x] 2. No empty judge door: server-rendered rows on /receipts, /windows, /judge, /app; checked with JS on and off at 390, 820, 1440
- [x] 3. Traction counter on /proof and in the README; Try it free button; TESTERS.md
- [x] 4. README completion: links table, The moment, What is true / Source, Explore in 2 minutes, truth table, Findings, fewer badges
- [x] 5. Repo hygiene: TASK.md at the repo root, reference/ ignored and untracked
- [x] 6. Guided tour for the video, recorded to docs/video/tour.webm
- [x] 7. Mainnet receipt: one plain pm-AMM market on a Jupiter borrow rate, settled by key with the same math
- [x] 8. Re-run everything, red team pass with five roles, update SUBMISSION_SOLANA.md
