/**
 * Address lookup table: buy several bands of one window in a single transaction. Records legacy and v0 sizes and compute units
 * to data/alt-results.json. Opens its own window (kept open for 15 minutes so the share link can be tried against it).
 */
import { AddressLookupTableProgram, ComputeBudgetProgram, PublicKey, Transaction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodeConfig, decodeWindow, pm } from "@demurrage/client";
import { devnet, dem, keypair, send, recordMirror, sleep, ataIx, sdk, ROOT, SOL_CUSTODY, DEVNET_MUSDC, PM_AMM_PROGRAM } from "./lib.js";

const c = devnet(); const deployer = keypair("DEPLOYER"), rec = keypair("RECORDER"), trader = keypair("TRADER"), lp = keypair("LP");
const pmc = sdk.PmAmmClient.readOnly(c, PM_AMM_PROGRAM, DEVNET_MUSDC);
const authority = dem.pdas.authority();

let id: number; let w: ReturnType<typeof decodeWindow>;
if (process.env.WINDOW) {
  id = Number(process.env.WINDOW); w = decodeWindow(Buffer.from((await c.getAccountInfo(dem.pdas.window(id)))!.data));
} else {
  await recordMirror(rec);
  const cfg = decodeConfig(Buffer.from((await c.getAccountInfo(dem.pdas.config()))!.data));
  id = Number(cfg.windowCount); const groupId = BigInt(Date.now());
  await send(c, [dem.openWindow({ opener: deployer.publicKey, windowId: id, groupId, duration: 900, edges: [1250, 2500, 5000], name: "Demurrage SOL borrow cap", indexAccount: dem.pdas.mirror(SOL_CUSTODY), collateralMint: DEVNET_MUSDC })], [deployer]);
  for (let i = 0; i < 4; i++) await send(c, [dem.addLeg({ caller: deployer.publicKey, windowId: id, groupId, legIndex: i, marketId: BigInt(Date.now()) + BigInt(i), collateralMint: DEVNET_MUSDC })], [deployer], 600_000);
  w = decodeWindow(Buffer.from((await c.getAccountInfo(dem.pdas.window(id)))!.data));
  for (const market of w.legs) await send(c, [ataIx(lp.publicKey, DEVNET_MUSDC, lp.publicKey), await pmc.ix.depositLiquidity({ signer: lp.publicKey, market, amount: 50_000_000n })], [lp], 1_400_000);
  
  
}
console.log("window", id, "open until", new Date(Number(w.endTs) * 1000).toISOString());

// two band buys in one transaction
const legs = [2, 3];
const ixs = [ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 })];
for (const i of legs) {
  const market = w.legs[i];
  ixs.push(ataIx(trader.publicKey, pm.yesMint(market), trader.publicKey), ataIx(trader.publicKey, pm.noMint(market), trader.publicKey),
    await pmc.ix.swap({ signer: trader.publicKey, market, direction: "usdcToYes", amountIn: 2_000_000n, minOutput: 1n, creatorAuthority: authority }));
}
const { blockhash } = await c.getLatestBlockhash();
const legacy = new Transaction().add(...ixs); legacy.feePayer = trader.publicKey; legacy.recentBlockhash = blockhash;
let legacyBytes: number | string; try { legacyBytes = legacy.serialize({ requireAllSignatures: false, verifySignatures: false }).length; } catch (e: any) { legacyBytes = `does not serialize: ${String(e.message).split("\n")[0]}`; }

// lookup table with every static account the buys touch
const keys = new Set<string>();
for (const ix of ixs) { keys.add(ix.programId.toBase58()); for (const k of ix.keys) if (!k.isSigner) keys.add(k.pubkey.toBase58()); }
let table!: PublicKey;
{
  const base = await c.getSlot("confirmed");
  for (let k = 3; k < 40; k++) { // a skipped slot is not in SlotHashes, so step back until one is accepted
    const [createIx, t] = AddressLookupTableProgram.createLookupTable({ authority: deployer.publicKey, payer: deployer.publicKey, recentSlot: base - k });
    try { await send(c, [createIx], [deployer]); table = t; break; } catch (e: any) { if (!/not a recent slot|invalid instruction data/i.test(String(e.message) + String(e.transactionMessage ?? ""))) throw e; }
  }
  if (!table) throw new Error("could not create lookup table");
}
const list = [...keys].map((k) => new PublicKey(k));
for (let i = 0; i < list.length; i += 20) await send(c, [AddressLookupTableProgram.extendLookupTable({ lookupTable: table, authority: deployer.publicKey, payer: deployer.publicKey, addresses: list.slice(i, i + 20) })], [deployer]);
console.log("lookup table", table.toBase58(), list.length, "addresses; waiting for activation");
await sleep(3000);
let alt = (await c.getAddressLookupTable(table)).value;
for (let t = 0; t < 10 && !(alt && alt.state.addresses.length >= list.length); t++) { await sleep(2000); alt = (await c.getAddressLookupTable(table)).value; }
const msg = new TransactionMessage({ payerKey: trader.publicKey, recentBlockhash: (await c.getLatestBlockhash()).blockhash, instructions: ixs }).compileToV0Message([alt!]);
const vtx = new VersionedTransaction(msg); vtx.sign([trader]);
const v0Bytes = vtx.serialize().length;
const sig = await c.sendTransaction(vtx, { skipPreflight: false });
await c.confirmTransaction(sig, "confirmed");
const tx = await c.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
const out = { window: id, bands: legs.length, lookupTable: table.toBase58(), addresses: list.length, legacyBytes, v0Bytes, computeUnits: tx?.meta?.computeUnitsConsumed ?? null, signature: sig, ends: Number(w.endTs) };
writeFileSync(resolve(ROOT, "data/alt-results.json"), JSON.stringify(out, null, 2));
console.log(out);
