/**
 * Sample all five Jupiter custodies from mainnet (read only) and write data/rate-samples.jsonl.
 *   tsx sample-rates.ts [minutes] [intervalSeconds]
 * Used to pick the custody whose realized rate moves most over a 6 to 15 minute window.
 */
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { CUSTODIES, decodeCustody } from "@demurrage/jupiter";
import { indexNow, rateBpsE9, utilization } from "@demurrage/core";
import { mainnet, sleep, ROOT } from "./devnet/lib.js";

const minutes = Number(process.argv[2] ?? 14), every = Number(process.argv[3] ?? 30);
const out = resolve(ROOT, "data/rate-samples.jsonl");
const m = mainnet();
const end = Date.now() + minutes * 60_000;
while (Date.now() < end) {
  const now = BigInt(Math.floor(Date.now() / 1000));
  await Promise.all(Object.entries(CUSTODIES).map(async ([sym, key]) => {
    const info = await m.getAccountInfo(key); if (!info) return;
    const c = decodeCustody(info.data);
    const cs = { cumulative: c.cumulative, lastUpdate: c.lastUpdate, owned: c.owned, locked: c.locked, minBps: c.minBps, maxBps: c.maxBps, targetBps: c.targetBps, targetUtil: c.targetUtil };
    const i = indexNow(cs as any, now);
    appendFileSync(out, JSON.stringify({ t: Number(now), sym, cum: c.cumulative.toString(), lastUpdate: Number(c.lastUpdate), idx: i?.toString() ?? null, util: utilization(cs as any), rateBpsE9: rateBpsE9(cs as any)?.toString() ?? null }) + "\n");
  }));
  await sleep(every * 1000);
}
console.log("done");
