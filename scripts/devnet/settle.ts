/** Settle crank: refreshes the mirror, settles every expired unsettled window, cascades the legs. Anyone can run it. Devnet only. */
import { PublicKey } from "@solana/web3.js";
import { decodeConfig, decodeWindow } from "@demurrage/client";
import { devnet, dem, keypair, send, recordMirror } from "./lib.js";

const c = devnet(); const crank = keypair("CRANK"); const rec = keypair("RECORDER");
const cfg = decodeConfig(Buffer.from((await c.getAccountInfo(dem.pdas.config()))!.data));
const now = Math.floor(Date.now() / 1000);
const refreshed = new Set<string>(); let touched = false; let failed = 0;
for (let id = 0; id < Number(cfg.windowCount); id++) {
  const info = await c.getAccountInfo(dem.pdas.window(id)); if (!info) continue;
  const w = decodeWindow(Buffer.from(info.data));
  if (w.settled || now < Number(w.endTs)) continue;
  touched = true;
  try {
    // Each window names its own index account and custody; refresh that mirror once, then settle against it.
    const custody = w.custody.toBase58();
    if (!refreshed.has(custody)) { await recordMirror(rec, w.custody); refreshed.add(custody); }
    const ix = dem.settle({ settler: crank.publicKey, windowId: id, groupId: w.groupId, indexAccount: w.indexAccount });
    console.log("settle window", id, await send(c, [ix], [crank]));
    for (let i = 0; i < w.legCount; i++) {
      try { console.log(" cascade", i, await send(c, [dem.cascade({ windowId: id, groupId: w.groupId, legIndex: i, market: w.legs[i] })], [crank])); } catch (e: any) { console.log(" cascade", i, "skipped:", e.message.split("\n")[0]); }
    }
  } catch (e: any) { failed++; console.log("window", id, "skipped:", String(e.message).split("\n")[0]); }
}
if (!touched) console.log("nothing to settle");
else if (failed) console.log(failed, "window(s) could not be settled this run");
