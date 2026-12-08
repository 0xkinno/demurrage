/**
 * Devnet rehearsal. Index copied from mainnet.
 *   rehearse.ts open     fund wallets, open a four-band window, attach legs, seed, trade
 *   rehearse.ts finish   after expiry: an outsider wallet settles, legs cascade, the trader claims
 * State and signatures are written to data/devnet-rehearsal.json.
 */
import { SystemProgram, PublicKey } from "@solana/web3.js";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { decodeConfig, decodeWindow, decodeSettledLog, pm } from "@demurrage/client";
import { devnet, dem, keypair, send, recordMirror, sleep, ata, ataIx, sdk, ROOT, SOL_CUSTODY, DEVNET_MUSDC, PM_AMM_PROGRAM } from "./lib.js";

const OUT = resolve(ROOT, "data/devnet-rehearsal.json");
const state: any = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { windows: [] };
const save = () => writeFileSync(OUT, JSON.stringify(state, null, 2));
const c = devnet();
const deployer = keypair("DEPLOYER"), rec = keypair("RECORDER"), trader = keypair("TRADER"), lp = keypair("LP"), outsider = keypair("OUTSIDER");
const pmc = sdk.PmAmmClient.readOnly(c, PM_AMM_PROGRAM, DEVNET_MUSDC);
const authority = dem.pdas.authority();

async function faucet(w: PublicKey) {
  const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: w.toBase58() }) });
  console.log("faucet", w.toBase58().slice(0, 6), r.status, (await r.text()).slice(0, 120));
}
async function fund(w: PublicKey, lamports: number) {
  if ((await c.getBalance(w)) < lamports / 2) await send(c, [SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: w, lamports })], [deployer]);
}

async function open() {
  for (const k of [trader, lp, outsider]) await fund(k.publicKey, 150_000_000);
  await faucet(trader.publicKey); await faucet(lp.publicKey);
  await send(c, [ataIx(deployer.publicKey, DEVNET_MUSDC, authority), ataIx(deployer.publicKey, DEVNET_MUSDC, sdk.PROTOCOL_DAO)], [deployer]);
  const m = await recordMirror(rec);
  const cfg = decodeConfig(Buffer.from((await c.getAccountInfo(dem.pdas.config()))!.data));
  const id = Number(cfg.windowCount); const groupId = BigInt(Date.now());
  const edges = [1250, 2500, 5000];
  const sigs: Record<string, any> = { mirror: m.sig };
  sigs.open = await send(c, [dem.openWindow({ opener: deployer.publicKey, windowId: id, groupId, duration: 360, edges, name: "Demurrage SOL borrow cap", indexAccount: dem.pdas.mirror(SOL_CUSTODY), collateralMint: DEVNET_MUSDC })], [deployer]);
  sigs.legs = [];
  for (let i = 0; i < 4; i++) sigs.legs.push(await send(c, [dem.addLeg({ caller: deployer.publicKey, windowId: id, groupId, legIndex: i, marketId: BigInt(Date.now()) + BigInt(i), collateralMint: DEVNET_MUSDC })], [deployer], 600_000));
  const w = decodeWindow(Buffer.from((await c.getAccountInfo(dem.pdas.window(id)))!.data));
  sigs.deposits = [];
  for (const market of w.legs) sigs.deposits.push(await send(c, [ataIx(lp.publicKey, DEVNET_MUSDC, lp.publicKey), await pmc.ix.depositLiquidity({ signer: lp.publicKey, market, amount: 50_000_000n })], [lp], 1_400_000));
  sigs.buys = [];
  for (const i of (process.env.BUY_LEGS ?? "2,3").split(",").map(Number)) {
    const market = w.legs[i];
    const swap = await pmc.ix.swap({ signer: trader.publicKey, market, direction: "usdcToYes", amountIn: BigInt(process.env.BUY_AMT ?? "10000000"), minOutput: 1n, creatorAuthority: authority });
    sigs.buys.push(await send(c, [ataIx(trader.publicKey, pm.yesMint(market), trader.publicKey), ataIx(trader.publicKey, pm.noMint(market), trader.publicKey), swap], [trader], 1_400_000));
  }
  state.windows.push({ id, groupId: groupId.toString(), endTs: Number(w.endTs), legs: w.legs.map((k) => k.toBase58()), sigs, label: "Rehearsal on devnet: index copied from mainnet." });
  save(); console.log("opened window", id, "ends", new Date(Number(w.endTs) * 1000).toISOString());
}

async function finish() {
  const rec0 = state.windows.at(-1); if (!rec0) throw new Error("no window");
  const wait = rec0.endTs + 5 - Math.floor(Date.now() / 1000);
  if (wait > 0) { console.log("waiting", wait, "s"); await sleep(wait * 1000); }
  const m = await recordMirror(rec); rec0.sigs.mirrorEnd = m.sig;
  const w = decodeWindow(Buffer.from((await c.getAccountInfo(dem.pdas.window(rec0.id)))!.data));
  rec0.sigs.settle = await send(c, [dem.settle({ settler: outsider.publicKey, windowId: rec0.id, groupId: w.groupId, indexAccount: dem.pdas.mirror(SOL_CUSTODY) })], [outsider]);
  const tx = await c.getTransaction(rec0.sigs.settle, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  const ev = tx?.meta?.logMessages?.map((l) => decodeSettledLog(l.replace("Program data: ", ""))).find(Boolean);
  rec0.settled = ev ? { realizedBps: ev.realizedBps.toString(), winningLeg: ev.winningLeg, iStart: ev.iStart.toString(), iEnd: ev.iEnd.toString() } : null;
  rec0.sigs.cascade = [];
  for (let i = 0; i < w.legCount; i++) rec0.sigs.cascade.push(await send(c, [dem.cascade({ windowId: rec0.id, groupId: w.groupId, legIndex: i, market: w.legs[i] })], [outsider]).catch((e) => `skipped: ${e.message.split("\n")[0]}`));
  const win = w.legs[rec0.settled?.winningLeg ?? 0];
  const g = await c.getTokenAccountBalance(ata(DEVNET_MUSDC, trader.publicKey)).then((b) => BigInt(b.value.amount));
  try { rec0.sigs.claim = await send(c, [await pmc.ix.claimWinnings({ signer: trader.publicKey, market: win })], [trader]); } catch (e: any) { rec0.sigs.claim = `no claim: ${e.message.split("\n")[0]}`; }
  const g2 = await c.getTokenAccountBalance(ata(DEVNET_MUSDC, trader.publicKey)).then((b) => BigInt(b.value.amount));
  rec0.claimedBaseUnits = (g2 - g).toString();
  save(); console.log(JSON.stringify(rec0.settled), "claimed", rec0.claimedBaseUnits);
}
/** Resume: attach to an already opened and seeded window (by id), buy, and record it. */
async function buy(id: number) {
  const w = decodeWindow(Buffer.from((await c.getAccountInfo(dem.pdas.window(id)))!.data));
  const sigs: Record<string, any> = { note: "resumed after a compute budget retry" };
  sigs.buys = [];
  for (const i of (process.env.BUY_LEGS ?? "2,3").split(",").map(Number)) {
    const market = w.legs[i];
    const swap = await pmc.ix.swap({ signer: trader.publicKey, market, direction: "usdcToYes", amountIn: BigInt(process.env.BUY_AMT ?? "10000000"), minOutput: 1n, creatorAuthority: authority });
    sigs.buys.push(await send(c, [ataIx(trader.publicKey, pm.yesMint(market), trader.publicKey), ataIx(trader.publicKey, pm.noMint(market), trader.publicKey), swap], [trader], 1_400_000));
  }
  state.windows.push({ id, groupId: w.groupId.toString(), endTs: Number(w.endTs), legs: w.legs.map((k) => k.toBase58()), sigs, label: "Rehearsal on devnet: index copied from mainnet." });
  save(); console.log("bought on window", id, "ends", new Date(Number(w.endTs) * 1000).toISOString());
}
const mode = process.argv[2];
await (mode === "finish" ? finish() : mode === "buy" ? buy(Number(process.argv[3])) : open());
