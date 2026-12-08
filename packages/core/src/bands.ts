import { annualBps, type CurveState } from "./indexMath";

/** Half-open bands: band 0 is [0, e0), band i is [e(i-1), e(i)), last is [e_last, inf). */
export function bandOf(r: bigint, edges: number[]): number {
  let i = 0;
  for (const e of edges) {
    if (r >= BigInt(e)) i += 1;
    else break;
  }
  return i;
}

export interface Band { index: number; lo: number; hi: number | null }

export function bandsFromEdges(edges: number[]): Band[] {
  const out: Band[] = [];
  for (let i = 0; i <= edges.length; i++) {
    out.push({ index: i, lo: i === 0 ? 0 : edges[i - 1], hi: i === edges.length ? null : edges[i] });
  }
  return out;
}

export function bandLabel(b: Band): string {
  const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`;
  return b.hi === null ? `${pct(b.lo)} and above` : `${pct(b.lo)} to ${pct(b.hi)}`;
}

/** Default edges from the current annual rate: under current, current to 2x, 2x to 4x, above 4x. */
export function defaultEdges(c: CurveState): number[] {
  const cur = Math.max(100, Math.round(annualBps(c) ?? 1000));
  const round = (x: number) => Math.max(100, Math.round(x / 50) * 50);
  const a = round(cur), b = round(cur * 2), d = round(cur * 4);
  return [...new Set([a, b > a ? b : a + 50, d > b ? d : b + 50])].sort((x, y) => x - y);
}
