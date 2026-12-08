/** Index recorder: copies the mainnet SOL custody index to the devnet IndexMirror. Usage: record.ts [count] [gapSeconds] */
import { keypair, recordMirror, sleep } from "./lib.js";
const n = Number(process.argv[2] ?? 1), gap = Number(process.argv[3] ?? 60);
const rec = keypair("RECORDER");
for (let i = 0; i < n; i++) {
  const { sig, snap } = await recordMirror(rec);
  console.log(new Date().toISOString(), "mirror", sig, "cumulative", snap.cumulative.toString(), "source slot", snap.sourceSlot.toString());
  if (i < n - 1) await sleep(gap * 1000);
}
