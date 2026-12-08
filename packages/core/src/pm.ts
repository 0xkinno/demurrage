/**
 * Port of the pm-AMM pricing (Moallemi and Robinson, 2024) used for quotes.
 * L_eff = L0 * sqrt(T - t); P(yes) = Phi((y - x) / L_eff). Token amounts are float base units.
 * Stored reserves are as of `lastAccrualTs`; they are rescaled to `now` before quoting.
 */
const phi = (z: number) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
export function capitalPhi(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + p * x);
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}
const xyFromU = (u: number, l: number): [number, number] => {
  const base = u * capitalPhi(u) + phi(u);
  return [l * (base - u), l * base];
};
const bisect = (f: (u: number) => number, target: number, increasing: boolean) => {
  let lo = -8, hi = 8;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if ((f(mid) < target) === increasing) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
};

export const FEE_BPS = 200; // 2% on the USDC leg

/** I80F48 raw bits (as bigint or string) to a float. */
export const fixedToNumber = (bits: bigint | string | number): number => Number(BigInt(bits)) / 2 ** 48;

export interface MarketPricing {
  lZero: number; reserveYes: number; reserveNo: number; lastAccrualTs: number; endTs: number;
}
export interface Quote { tokens: number; fee: number; priceBefore: number; priceAfter: number; avgPrice: number; impactBps: number }

export function currentReserves(m: MarketPricing, now: number) {
  const remaining = Math.max(0, m.endTs - now);
  const last = Math.max(1, m.endTs - m.lastAccrualTs);
  const k = Math.sqrt(remaining / last);
  return { x: m.reserveYes * k, y: m.reserveNo * k, lEff: m.lZero * Math.sqrt(remaining) };
}
export function priceYes(m: MarketPricing, now: number): number {
  const { x, y, lEff } = currentReserves(m, now);
  return lEff > 0 ? capitalPhi((y - x) / lEff) : 0.5;
}

/** Collateral in, YES (or NO) out. Quote on 98% of the input (the fee is taken on the USDC leg). */
export function quoteBuy(m: MarketPricing, now: number, usdcIn: number, side: "yes" | "no", rescale = true): Quote {
  const base = rescale ? currentReserves(m, now) : { x: m.reserveYes, y: m.reserveNo, lEff: m.lZero * Math.sqrt(Math.max(0, m.endTs - now)) };
  const { x, y, lEff } = base;
  const fee = (usdcIn * FEE_BPS) / 10_000;
  const amountIn = usdcIn - fee;
  const priceBefore = lEff > 0 ? capitalPhi((y - x) / lEff) : 0.5;
  if (lEff <= 0 || amountIn <= 0) return { tokens: 0, fee, priceBefore, priceAfter: priceBefore, avgPrice: 0, impactBps: 0 };
  let tokens: number, priceAfter: number;
  if (side === "yes") {
    const yn = y + amountIn;
    const u = bisect((v) => xyFromU(v, lEff)[1], yn, true);
    const xn = xyFromU(u, lEff)[0];
    tokens = amountIn + (x - xn); priceAfter = capitalPhi((yn - xn) / lEff);
  } else {
    const xn = x + amountIn;
    const u = bisect((v) => xyFromU(v, lEff)[0], xn, false);
    const yn = xyFromU(u, lEff)[1];
    tokens = amountIn + (y - yn); priceAfter = capitalPhi((yn - xn) / lEff);
  }
  tokens = Math.max(0, tokens);
  const pb = side === "yes" ? priceBefore : 1 - priceBefore, pa = side === "yes" ? priceAfter : 1 - priceAfter;
  return { tokens, fee, priceBefore: pb, priceAfter: pa, avgPrice: tokens > 0 ? usdcIn / tokens : 0, impactBps: pb > 0 ? Math.round((Math.abs(pa - pb) / pb) * 10_000) : 0 };
}
