/** Liquidation price estimate: equity (collateral + pnl - borrow fee) falls to size / maxLeverage + close fee. */
export function liqPrice(p: { side: "long" | "short"; entry: number; size: number; collateral: number; closeFee: number; borrowFee: number; maxLeverage?: number }): number {
  const maxLev = p.maxLeverage ?? 500;
  const k = (p.size / maxLev + p.closeFee - p.collateral + p.borrowFee) / p.size;
  return p.side === "long" ? p.entry * (1 + k) : p.entry * (1 - k);
}
export interface CreepPoint { hour: number; liq: number; fee: number }
/** Liquidation price walking toward the mark while the price stays flat, at the current hourly rate. */
export function creepSeries(p: { side: "long" | "short"; entry: number; size: number; collateral: number; closeFee: number; borrowFeeNow: number; hourlyBps: number; hours?: number }): CreepPoint[] {
  const hours = p.hours ?? 168; const out: CreepPoint[] = [];
  for (let h = 0; h <= hours; h += 2) {
    const fee = p.borrowFeeNow + (p.size * (p.hourlyBps / 10_000)) * h;
    out.push({ hour: h, fee, liq: liqPrice({ side: p.side, entry: p.entry, size: p.size, collateral: p.collateral, closeFee: p.closeFee, borrowFee: fee }) });
  }
  return out;
}
