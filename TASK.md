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
- [ ] Mainnet deploy: not part of this build (budget mode). Documented next step with measured size and rent
- [x] scripts/facts to docs/FACTS.json; /proof; check-live script

## P1: judge experience and presentation
- [x] DESIGN.md, landing page, all pages styled
- [x] Playwright at six viewports, axe clean, console clean, test-wallet flow exercised
- [x] /judge walk
- [x] JLP Write caps flow (deposit_liquidity)
- [x] README, EVIDENCE, PROOF, PROGRESS, MILESTONES, SDK_SURFACE, RISK
- [ ] Video recorded and uploaded (human)
- [x] SUBMISSION_SOLANA.md, THREAD.md
- [ ] Red team pass on the deployed URL

## P2
- [ ] Address lookup table for multi-leg buys
- [ ] Solana Action for sharing a cap
- [ ] Second index adapter
- [ ] Backtest
- [ ] Freeze: tag the submitted commit, never redeploy over the submitted URL
