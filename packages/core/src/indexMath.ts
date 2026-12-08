/**
 * Borrow-index math. Integer (bigint) only, multiply before divide, identical to
 * programs/demurrage/src/index.rs. Jupiter's custody accrues `cumulative_interest_rate`
 * (1e9 precision) at the jump-rate curve's annual rate for current utilization.
 */
export const SECONDS_PER_YEAR = 31_536_000n;
export const RATE_POWER = 1_000_000_000n;
export const BPS = 10_000n;

export interface CurveState {
  cumulative: bigint;
  lastUpdate: bigint;
  owned: bigint;
  locked: bigint;
  minBps: bigint;
  maxBps: bigint;
  targetBps: bigint;
  /** 1e9 precision */
  targetUtil: bigint;
}

/** Annual rate in bps scaled by 1e9. null when the curve cannot be evaluated. */
export function rateBpsE9(c: CurveState): bigint | null {
  if (c.owned === 0n || c.targetUtil === 0n || c.targetUtil >= RATE_POWER) return null;
  const u = (c.locked * RATE_POWER) / c.owned;
  const t = c.targetUtil;
  if (u <= t) {
    if (c.targetBps < c.minBps) return null;
    return c.minBps * RATE_POWER + (((c.targetBps - c.minBps) * u * RATE_POWER) / t);
  }
  if (c.maxBps < c.targetBps) return null;
  return c.targetBps * RATE_POWER + (((c.maxBps - c.targetBps) * (u - t) * RATE_POWER) / (RATE_POWER - t));
}

/** Annual rate in bps as a float, for display only. */
export function annualBps(c: CurveState): number | null {
  const r = rateBpsE9(c);
  return r === null ? null : Number(r) / 1e9;
}

export function utilization(c: CurveState): number {
  return c.owned === 0n ? 0 : Number((c.locked * RATE_POWER) / c.owned) / 1e9;
}

/** I(now) = cumulative + rate_bps_e9 * dt / (10_000 * SECONDS_PER_YEAR) */
export function indexNow(c: CurveState, now: bigint): bigint | null {
  const r = rateBpsE9(c);
  if (r === null) return null;
  const dt = now > c.lastUpdate ? now - c.lastUpdate : 0n;
  return c.cumulative + (r * dt) / (BPS * SECONDS_PER_YEAR);
}

/** Realized annualized rate in bps, rounded down. */
export function realizedBps(iStart: bigint, iEnd: bigint, tStart: bigint, tEnd: bigint): bigint | null {
  if (iEnd < iStart || tEnd <= tStart) return null;
  return ((iEnd - iStart) * BPS * SECONDS_PER_YEAR) / (RATE_POWER * (tEnd - tStart));
}

/** Bill in USD for a position of `sizeUsd` over an index move (what Jupiter charges). */
export function billUsd(sizeUsd: number, iStart: bigint, iEnd: bigint): number {
  return (sizeUsd * Number(iEnd - iStart)) / 1e9;
}
