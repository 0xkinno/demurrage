/** Settle crank: refreshes the mirror, settles every expired unsettled window, cascades the legs. Anyone can run it. Devnet only. */
import { PublicKey } from "@solana/web3.js";
import { decodeConfig, decodeWindow } from "@demurrage/client";
import { devnet, dem, keypair, send, recordMirror, SOL_CUSTODY } from "./lib.js";

const c = devnet(); const crank = keypair("CRANK"); const rec = keypair("RECORDER");
const cfg = decodeConfig(Buffer.from((await c.getAccountInfo(dem.pdas.config()))!.data));
const now = Math.floor(Date.now() / 1000);
let refreshed = false;
for (let id = 0; id < Number(cfg.windowCount); id++) {
  const info = await c.getAccountInfo(dem.pdas.window(id)); if (!info) continue;
  const w = decodeWindow(Buffer.from(info.data));
  if (w.settled || now < Number(w.endTs)) continue;
  if (!refreshed) { await recordMirror(rec); refreshed = true; }
  const ix = dem.settle({ settler: crank.publicKey, windowId: id, groupId: w.groupId, indexAccount: dem.pdas.mirror(SOL_CUSTODY) });
  console.log("settle window", id, await send(c, [ix], [crank]));
  for (let i = 0; i < w.legCount; i++) {
    try { console.log(" cascade", i, await send(c, [dem.cascade({ windowId: id, groupId: w.groupId, legIndex: i, market: w.legs[i] })], [crank])); } catch (e: any) { console.log(" cascade", i, "skipped:", e.message.split("\n")[0]); }
  }
}
if (!refreshed) console.log("nothing to settle");
