/**
 * Short rehearsal windows with band edges set tightly around the live realized rate, so the outcome is uncertain.
 *   tight.ts open <SYMBOL> <durationSeconds> "<e1,e2,e3>;<e1,e2,e3>;..."   one window per edge set
 *   tight.ts finish                                                         settle every open tight window from an outsider key, cascade, claim
 * Index copied from mainnet. Signatures are appended to data/devnet-rehearsal.json.
 */
import { PublicKey } from "@solana/web3.js";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { CUSTODIES } from "@demurrage/jupiter";
import { decodeConfig, decodeWindow, decodeSettledLog, pm } from "@demurrage/client";
import { devnet, dem, keypair, send, recordMirror, sleep, ata, ataIx, sdk, ROOT, DEVNET_MUSDC, PM_AMM_PROGRAM } from "./lib.js";

const OUT = resolve(ROOT, "data/devnet-rehearsal.json");
const state: any = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { windows: [] };
const save = () => writeFileSync(OUT, JSON.stringify(state, null, 2));
const c = devnet();
const deployer = keypair("DEPLOYER"), rec = keypair("RECORDER"), trader = keypair("TRADER"), lp = keypair(process.env.LP_NAME ?? "DEPLOYER"), outsider = keypair("OUTSIDER");
const pmc = sdk.PmAmmClient.readOnly(c, PM_AMM_PROGRAM, DEVNET_MUSDC);
const authority = dem.pdas.authority();
const SEED = BigInt(process.env.SEED_AMT ?? "20000000"), BUY = BigInt(process.env.BUY_AMT ?? "3000000");
const BUY_LEGS = (process.env.BUY_LEGS ?? "2,3").split(",").map(Number);

async function open(sym: keyof typeof CUSTODIES, duration: number, edges: number[]) {
  const custody = CUSTODIES[sym];
  const m = await recordMirror(rec, custody);
  const cfg = decodeConfig(Buffer.from((await c.getAccountInfo(dem.pdas.config()))!.data));
  const id = Number(cfg.windowCount); const groupId = BigInt(Date.now());
  const sigs: Record<string, any> = { mirror: m.sig };
  sigs.open = await send(c, [dem.openWindow({ opener: deployer.publicKey, windowId: id, groupId, duration, edges, name: `Demurrage ${sym} borrow cap`, indexAccount: dem.pdas.mirror(custody), collateralMint: DEVNET_MUSDC })], [deployer]);
  sigs.legs = [];
  for (let i = 0; i < edges.length + 1; i++) sigs.legs.push(await send(c, [dem.addLeg({ caller: deployer.publicKey, windowId: id, groupId, legIndex: i, marketId: BigInt(Date.now()) + BigInt(i), collateralMint: DEVNET_MUSDC })], [deployer], 600_000));
  const w = decodeWindow(Buffer.from((await c.getAccountInfo(dem.pdas.window(id)))!.data));
  sigs.deposits = [];
  for (const market of w.legs) sigs.deposits.push(await send(c, [ataIx(lp.publicKey, DEVNET_MUSDC, lp.publicKey), await pmc.ix.depositLiquidity({ signer: lp.publicKey, market, amount: SEED })], [lp], 1_400_000));
  sigs.buys = [];
  for (const i of BUY_LEGS.filter((x) => x < w.legCount)) {
    const market = w.legs[i];
    // the first swaps right after the seed deposits can be refused as InsufficientVault; waiting a few seconds lets the market settle its accrual
    let done = false;
    for (let attempt = 0; attempt < 6 && !done; attempt++) {
      try {
        const swap = await pmc.ix.swap({ signer: trader.publicKey, market, direction: "usdcToYes", amountIn: BUY, minOutput: 1n, creatorAuthority: authority });
        sigs.buys.push(await send(c, [ataIx(trader.publicKey, pm.yesMint(market), trader.publicKey), ataIx(trader.publicKey, pm.noMint(market), trader.publicKey), swap], [trader], 1_400_000));
        done = true;
      } catch (e: any) { console.log("leg", i, "buy refused (attempt", attempt + 1, "), waiting 20s:", (String(e.message).match(/Error Code: (\w+)/) ?? [])[1]); await sleep(20_000); }
    }
    if (!done) throw new Error(`could not buy leg ${i}`);
  }
  state.windows.push({ id, tight: true, custody: sym, edges, groupId: groupId.toString(), endTs: Number(w.endTs), startTs: Number(w.startTs), legs: w.legs.map((k) => k.toBase58()), boughtLegs: BUY_LEGS, sigs, label: "Short rehearsal window, bands set around the live rate. Index copied from mainnet." });
  save(); console.log("opened", sym, "window", id, "edges", edges.join("/"), "ends", new Date(Number(w.endTs) * 1000).toISOString());
}

async function finish() {
  const todo = state.windows.filter((w: any) => w.tight && !w.settled).sort((a: any, b: any) => a.endTs - b.endTs);
  for (const r of todo) {
    const wait = r.endTs + 4 - Math.floor(Date.now() / 1000); if (wait > 0) { console.log("window", r.id, "waiting", wait, "s"); await sleep(wait * 1000); }
    const custody = CUSTODIES[r.custody as keyof typeof CUSTODIES];
    const m = await recordMirror(rec, custody); r.sigs.mirrorEnd = m.sig;
    const w = decodeWindow(Buffer.from((await c.getAccountInfo(dem.pdas.window(r.id)))!.data));
    r.sigs.settle = await send(c, [dem.settle({ settler: outsider.publicKey, windowId: r.id, groupId: w.groupId, indexAccount: dem.pdas.mirror(custody) })], [outsider]);
    const tx = await c.getTransaction(r.sigs.settle, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    const ev = tx?.meta?.logMessages?.map((l) => decodeSettledLog(l.replace("Program data: ", ""))).find(Boolean);
    r.settled = ev ? { realizedBps: ev.realizedBps.toString(), winningLeg: ev.winningLeg, iStart: ev.iStart.toString(), iEnd: ev.iEnd.toString() } : null;
    r.sigs.cascade = [];
    for (let i = 0; i < w.legCount; i++) r.sigs.cascade.push(await send(c, [dem.cascade({ windowId: r.id, groupId: w.groupId, legIndex: i, market: w.legs[i] })], [outsider]).catch((e) => `skipped: ${e.message.split("\n")[0]}`));
    const wl = r.settled?.winningLeg ?? 0; const win = w.legs[wl];
    r.claimedBaseUnits = "0";
    if (r.boughtLegs.includes(wl)) {
      const bal = () => c.getTokenAccountBalance(ata(DEVNET_MUSDC, trader.publicKey)).then((b) => BigInt(b.value.amount));
      const g = await bal();
      try { r.sigs.claim = await send(c, [await pmc.ix.claimWinnings({ signer: trader.publicKey, market: win })], [trader]); } catch (e: any) { r.sigs.claim = `no claim: ${e.message.split("\n")[0]}`; }
      r.claimedBaseUnits = ((await bal()) - g).toString();
    } else r.sigs.claim = "no claim: the trader held no tokens on the winning band";
    r.paysAboveBand0 = wl >= 1 && BigInt(r.claimedBaseUnits) > 0n;
    save(); console.log("window", r.id, r.custody, JSON.stringify(r.settled), "claimed", r.claimedBaseUnits);
  }
}
const mode = process.argv[2];
if (mode === "open") {
  const [sym, dur, sets] = [process.argv[3] as keyof typeof CUSTODIES, Number(process.argv[4]), process.argv[5]];
  for (const set of sets.split(";")) await open(sym, dur, set.split(",").map(Number));
} else if (mode === "finish") await finish();
else console.log("usage: open <SYM> <seconds> 'e1,e2,e3;...' | finish");
