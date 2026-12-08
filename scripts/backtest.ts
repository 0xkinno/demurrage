/** Replay of the recorded Jupiter SOL custody series: every possible window of at least 330 seconds, run through the same band logic the program uses. */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { realizedBps, bandOf } from "@demurrage/core";
process.chdir(resolve(fileURLToPath(import.meta.url), "../.."));
const rows = readFileSync("data/sol_custody_readings.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r) => !r.err);
const edges = [1250, 2500, 5000];
const counts = [0, 0, 0, 0]; const rates: number[] = []; let n = 0;
for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
  const dt = rows[j].last_update - rows[i].last_update; if (dt < 330) continue;
  const r = realizedBps(BigInt(rows[i].cum), BigInt(rows[j].cum), BigInt(rows[i].last_update), BigInt(rows[j].last_update)); if (r === null) continue;
  counts[bandOf(r, edges)]++; rates.push(Number(r)); n++;
}
rates.sort((a, b) => a - b);
const out = { readings: rows.length, spanSeconds: rows.length ? rows.at(-1).last_update - rows[0].last_update : 0, windows: n, edges, bandCounts: counts, minBps: rates[0] ?? null, medianBps: rates[Math.floor(rates.length / 2)] ?? null, maxBps: rates.at(-1) ?? null };
writeFileSync("data/backtest.json", JSON.stringify(out, null, 2)); console.log(out);
