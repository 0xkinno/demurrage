/** Index recorder: copies mainnet Jupiter custody indexes to the devnet IndexMirror. Usage: record.ts [count] [gapSeconds] [SOL|ETH|BTC|USDC|USDT|all] */
import { CUSTODIES } from "@demurrage/jupiter";
import { keypair, recordMirror, sleep } from "./lib.js";
const n = Number(process.argv[2] ?? 1), gap = Number(process.argv[3] ?? 60), which = process.argv[4] ?? "SOL";
const symbols = (which === "all" ? ["SOL", "ETH", "BTC", "USDC", "USDT"] : [which]) as (keyof typeof CUSTODIES)[];
const rec = keypair("RECORDER");
for (let i = 0; i < n; i++) {
  for (const sym of symbols) {
    const { sig, snap } = await recordMirror(rec, CUSTODIES[sym]);
    console.log(new Date().toISOString(), sym, "mirror", sig, "cumulative", snap.cumulative.toString(), "source slot", snap.sourceSlot.toString());
  }
  if (i < n - 1) await sleep(gap * 1000);
}
