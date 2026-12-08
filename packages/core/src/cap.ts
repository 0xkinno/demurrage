/**
 * Cap sizing. A cap pays 1 unit of collateral per token when the winning band is one of the
 * chosen bands. The trader wants the payout in each covered band to offset the excess of the
 * window's bill over the bill at their ceiling.
 */
export interface CapBandPlan {
  band: number;
  /** representative annual rate in bps used to size the payout (band midpoint, or lo*1.25 for open top) */
  repBps: number;
  /** extra bill versus the ceiling, USD, if this band wins */
  excessUsd: number;
  /** pm-AMM tokens to hold on this band */
  tokens: number;
}

/** Window bill in USD at an annual rate (bps) for a position size over a duration. */
export function windowBillUsd(sizeUsd: number, annualRateBps: number, durationSec: number): number {
  return (sizeUsd * (annualRateBps / 10_000) * durationSec) / 31_536_000;
}

/**
 * Step-function cap: for every band whose floor is at or above the ceiling, buy tokens equal to
 * the excess bill in that band over the ceiling bill.
 */
export function planCap(opts: {
  sizeUsd: number;
  durationSec: number;
  ceilingBps: number;
  edges: number[];
}): CapBandPlan[] {
  const { sizeUsd, durationSec, ceilingBps, edges } = opts;
  const base = windowBillUsd(sizeUsd, ceilingBps, durationSec);
  const plans: CapBandPlan[] = [];
  for (let i = 0; i <= edges.length; i++) {
    const lo = i === 0 ? 0 : edges[i - 1];
    const hi = i === edges.length ? null : edges[i];
    if (hi !== null && hi <= ceilingBps) continue;
    const rep = hi === null ? lo * 1.25 : (Math.max(lo, ceilingBps) + hi) / 2;
    const excess = Math.max(0, windowBillUsd(sizeUsd, rep, durationSec) - base);
    plans.push({ band: i, repBps: rep, excessUsd: excess, tokens: excess });
  }
  return plans;
}
