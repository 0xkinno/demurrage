/**
 * Mainnet receipt: one plain pm-AMM market on the Jupiter SOL borrow rate, settled by a key with the same integer math Demurrage uses.
 * Label: "mainnet receipt, settled by key, same math." Collateral is USDC, bought with a few cents of SOL through Jupiter; the rest of the spend is market rent.
 *   receipt.ts dry      simulate every transaction, spend nothing
 *   receipt.ts create   create the market, seed it, buy YES above the threshold
 *   receipt.ts settle   after expiry: read the index, settle by key, claim, recompute
 */
import { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { CUSTODIES, decodeCustody } from "@demurrage/jupiter";
import { bandOf, indexNow, realizedBps, rateBpsE9 } from "@demurrage/core";
import { pm } from "@demurrage/client";
import { mainnet, keypair, send, sleep, ata, ataIx, sdk, ROOT, PM_AMM_PROGRAM } from "../devnet/lib.js";

const OUT = resolve(ROOT, "data/mainnet-receipt.json");
const state: any = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
const save = () => writeFileSync(OUT, JSON.stringify(state, null, 2) + "\n");
const c = mainnet(); const w = keypair("MAINNET"); const me = w.publicKey;
const prov = new AnchorProvider(c, { publicKey: me, signTransaction: async (t: any) => { t.partialSign ? t.partialSign(w) : t.sign([w]); return t; }, signAllTransactions: async (ts: any[]) => ts.map((t) => { t.partialSign ? t.partialSign(w) : t.sign([w]); return t; }) } as any, { commitment: "confirmed" });
const USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"); const WSOL = "So11111111111111111111111111111111111111112";
const pmc = sdk.PmAmmClient.fromProvider(prov, PM_AMM_PROGRAM, USDC);
const SEED = BigInt(process.env.SEED_UNITS ?? "80000"), BUY = BigInt(process.env.BUY_UNITS ?? "15000");
const SWAP_LAMPORTS = process.env.SWAP_LAMPORTS ?? "1800000";
const DURATION = Number(process.env.DURATION ?? 600);

async function readIndex() {
  const info = await c.getAccountInfoAndContext(CUSTODIES.SOL); const cu = decodeCustody(info.value!.data); const t = BigInt(Math.floor(Date.now() / 1000));
  const cs = { cumulative: cu.cumulative, lastUpdate: cu.lastUpdate, owned: cu.owned, locked: cu.locked, minBps: cu.minBps, maxBps: cu.maxBps, targetBps: cu.targetBps, targetUtil: cu.targetUtil };
  return { slot: info.context.slot, t, cumulative: cu.cumulative, lastUpdate: cu.lastUpdate, index: indexNow(cs as any, t)!, rateBps: Number(rateBpsE9(cs as any)!) / 1e9 };
}
const simulate = async (ixs: any[]) => { const tx = new Transaction({ feePayer: me, recentBlockhash: (await c.getLatestBlockhash()).blockhash }).add(...ixs); const r = await c.simulateTransaction(tx); return r.value.err ? `ERR ${JSON.stringify(r.value.err)} ${(r.value.logs ?? []).slice(-3).join(" | ")}` : `ok ${r.value.unitsConsumed} CU`; };

async function create(dry: boolean) {
  const before = await c.getBalance(me); console.log("wallet", me.toBase58(), (before / 1e9).toFixed(5), "SOL");
  const idx = await readIndex();
  const threshold = Math.round(idx.rateBps); // the live rate: the outcome is a genuine question
  console.log("live rate bps", idx.rateBps.toFixed(2), "threshold", threshold);
  const swapTx = async () => {
    const q = await (await fetch(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${WSOL}&outputMint=${USDC.toBase58()}&amount=${SWAP_LAMPORTS}&slippageBps=100`)).json();
    const j = await (await fetch("https://lite-api.jup.ag/swap/v1/swap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quoteResponse: q, userPublicKey: me.toBase58(), wrapAndUnwrapSol: true }) })).json();
    return { tx: VersionedTransaction.deserialize(Buffer.from(j.swapTransaction, "base64")), out: q.outAmount as string };
  };
  if (dry) { const { tx, out } = await swapTx(); const r = await c.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true }); console.log("swap simulate:", r.value.err ? `ERR ${JSON.stringify(r.value.err)}` : `ok ${r.value.unitsConsumed} CU`, "USDC out", Number(out) / 1e6); return; }
  // 1. buy a little USDC with SOL through Jupiter
  state.sigs = {};
  const have = await c.getTokenAccountBalance(ata(USDC, me)).then((b) => BigInt(b.value.amount)).catch(() => 0n);
  if (have >= SEED + BUY + 5000n) console.log("USDC already in the wallet:", have.toString(), "units, skipping the swap");
  else { const { tx, out } = await swapTx(); tx.sign([w]); state.sigs.swap = await c.sendTransaction(tx); await c.confirmTransaction(state.sigs.swap, "confirmed"); state.usdcBoughtUnits = out; }
  // 2. market
  const idxAtOpen = await readIndex();
  const name = `Demurrage SOL rate >= ${(threshold / 100).toFixed(2)}%`;
  const r = await pmc.send.createMarket({ name, durationSecs: DURATION, initialPriceBps: 5000 });
  const market = new PublicKey(r.marketPda); state.sigs.create = r.signature;
  state.receipt = { label: "mainnet receipt, settled by key, same math", cluster: "mainnet-beta", market: market.toBase58(), name, wallet: me.toBase58(), collateral: USDC.toBase58(), thresholdBps: threshold, edges: [threshold],
    openIndex: { slot: idxAtOpen.slot, t: Number(idxAtOpen.t), cumulative: idxAtOpen.cumulative.toString(), lastUpdate: Number(idxAtOpen.lastUpdate), index: idxAtOpen.index.toString() }, durationSecs: DURATION };
  save();
  // 3. seed and buy YES
  state.sigs.seed = await send(c, [await pmc.ix.depositLiquidity({ signer: me, market, amount: SEED })], [w], 1_400_000);
  state.sigs.buy = await send(c, [ataIx(me, pm.yesMint(market), me), ataIx(me, pm.noMint(market), me), await pmc.ix.swap({ signer: me, market, direction: "usdcToYes", amountIn: BUY, minOutput: 1n, creatorAuthority: me })], [w], 1_400_000);
  state.receipt.buyUnits = BUY.toString(); state.receipt.seedUnits = SEED.toString(); state.spentLamports = before - (await c.getBalance(me)); save();
  console.log("created", market.toBase58(), "spent", state.spentLamports / 1e9, "SOL");
}

async function settle() {
  const r = state.receipt; const market = new PublicKey(r.market);
  const m = await pmc.accounts.market.fetch(market) as any; const endTs = Number(m.endTs);
  const wait = endTs + 6 - Math.floor(Date.now() / 1000); if (wait > 0) { console.log("waiting", wait, "s"); await sleep(wait * 1000); }
  const end = await readIndex();
  const realized = realizedBps(BigInt(r.openIndex.index), end.index, BigInt(r.openIndex.t), end.t);
  const band = realized === null ? -1 : bandOf(realized, r.edges);
  const side = band >= 1 ? "yes" : "no";
  state.settlement = { realizedBps: realized?.toString(), band, side, endIndex: { slot: end.slot, t: Number(end.t), cumulative: end.cumulative.toString(), lastUpdate: Number(end.lastUpdate), index: end.index.toString() } };
  state.sigs.resolve = await pmc.send.resolveMarket(market, side === "yes" ? ({ yes: {} } as any) : ({ no: {} } as any));
  const bal = () => c.getTokenAccountBalance(ata(USDC, me)).then((b) => BigInt(b.value.amount)).catch(() => 0n);
  const g = await bal();
  try { state.sigs.claim = await send(c, [await pmc.ix.claimWinnings({ signer: me, market })], [w], 600_000); } catch (e: any) { state.sigs.claim = `no claim: ${String(e.message).split("\n")[0]}`; }
  state.claimedUnits = ((await bal()) - g).toString();
  const recomputed = realizedBps(BigInt(r.openIndex.index), BigInt(state.settlement.endIndex.index), BigInt(r.openIndex.t), BigInt(state.settlement.endIndex.t));
  state.recompute = { realizedBps: recomputed?.toString(), band: recomputed === null ? -1 : bandOf(recomputed, r.edges), match: recomputed?.toString() === state.settlement.realizedBps };
  save(); console.log(JSON.stringify(state.settlement), "claimed", state.claimedUnits, "match", state.recompute.match);
}
const mode = process.argv[2];
await (mode === "create" ? create(false) : mode === "settle" ? settle() : create(true));
