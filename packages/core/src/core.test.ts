import { describe, expect, it } from "vitest";
import { bandOf, bandsFromEdges, defaultEdges, indexNow, rateBpsE9, realizedBps, planCap, windowBillUsd, type CurveState } from "./index";

const st: CurveState = { cumulative: 1_090_761_428n, lastUpdate: 1000n, owned: 4_812_936_484_660_012n, locked: 361_309_986_273_304n,
  minBps: 1000n, maxBps: 15000n, targetBps: 3500n, targetUtil: 800_000_000n };

describe("index math", () => {
  it("matches a float reference below target", () => {
    const f = 1000 + ((3500 - 1000) * Number(st.locked)) / Number(st.owned) / 0.8;
    expect(Math.abs(Number(rateBpsE9(st)!) / 1e9 - f)).toBeLessThan(1e-3);
  });
  it("branches above target", () => {
    const r = Number(rateBpsE9({ ...st, locked: (st.owned * 9n) / 10n })!) / 1e9;
    expect(r).toBeGreaterThan(3500); expect(r).toBeLessThan(15000);
  });
  it("accrues and never goes back", () => {
    expect(indexNow(st, 1000n)).toBe(st.cumulative);
    expect(indexNow(st, 4600n)!).toBeGreaterThan(st.cumulative);
    expect(indexNow(st, 10n)).toBe(st.cumulative);
  });
  it("realized rate round trips", () => { expect(realizedBps(0n, 120_000_000n, 0n, 31_536_000n)).toBe(1200n); });
  it("refuses bad inputs", () => {
    expect(rateBpsE9({ ...st, owned: 0n })).toBeNull();
    expect(realizedBps(5n, 4n, 0n, 10n)).toBeNull();
    expect(realizedBps(0n, 5n, 10n, 10n)).toBeNull();
  });
});
describe("bands", () => {
  it("half open", () => {
    const e = [1000, 2000, 4000];
    expect([0n, 999n, 1000n, 3999n, 4000n, 10n ** 12n].map((r) => bandOf(r, e))).toEqual([0, 0, 1, 2, 3, 3]);
  });
  it("default edges ascend", () => {
    const e = defaultEdges(st); expect(e.length).toBeGreaterThan(1);
    expect([...e].sort((a, b) => a - b)).toEqual(e);
    expect(bandsFromEdges(e).length).toBe(e.length + 1);
  });
});
describe("cap", () => {
  it("pays only for bands above the ceiling and scales with excess", () => {
    const plan = planCap({ sizeUsd: 10_000, durationSec: 7 * 86400, ceilingBps: 2000, edges: [1250, 2500, 5000] });
    expect(plan.map((p) => p.band)).toEqual([1, 2, 3]); // band 1 straddles the ceiling
    expect(plan[1].tokens).toBeGreaterThan(plan[0].tokens);
    expect(windowBillUsd(10_000, 1000, 31_536_000)).toBeCloseTo(1000, 6);
  });
});
