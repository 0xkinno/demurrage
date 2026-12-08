import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, ComputeBudgetProgram, sendAndConfirmTransaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DemurrageClient, DEVNET_MUSDC, PM_AMM_PROGRAM, MODE_MIRROR, type MirrorSnap } from "@demurrage/client";
import { decodeCustody, CUSTODIES } from "@demurrage/jupiter";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const req = createRequire(import.meta.url);
export const sdk = req("@pm-amm/sdk") as typeof import("@pm-amm/sdk");

/** Env: process.env first (CI), then .env.local. */
function loadEnv() {
  const p = resolve(ROOT, ".env.local");
  if (!existsSync(p)) return;
  for (const l of readFileSync(p, "utf8").split("\n")) {
    const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
loadEnv();
export const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`missing ${k}`); return v; };
export const devnet = () => new Connection(env("RPC_DEVNET"), "confirmed");
export const mainnet = () => new Connection(env("RPC_MAINNET"), "confirmed");
export const PROGRAM_ID = new PublicKey(env("DEMURRAGE_PROGRAM_ID"));
export const dem = new DemurrageClient(PROGRAM_ID);
export const keypair = (name: string) => {
  const raw = process.env[`${name}_KEYPAIR_JSON`] ?? readFileSync(resolve(ROOT, env(`${name}_KEYPAIR`)), "utf8");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
};
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function send(c: Connection, ixs: TransactionInstruction[], signers: Keypair[], cu = 400_000) {
  const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: cu }), ...ixs);
  return Promise.race([sendAndConfirmTransaction(c, tx, signers, { commitment: "confirmed" }), new Promise<string>((_, rej) => setTimeout(() => rej(new Error("send timed out after 60s")), 60_000))]);
}

/** Read the live mainnet custody and shape it as a mirror update. The source signature is the latest transaction that touched the custody. */
export async function mainnetSnapshot(custody: PublicKey): Promise<MirrorSnap> {
  const m = mainnet();
  const [info, sigs] = await Promise.all([m.getAccountInfoAndContext(custody), m.getSignaturesForAddress(custody, { limit: 1 })]);
  const c = decodeCustody(info.value!.data);
  const sig = sigs[0]?.signature;
  const bs58 = req("bs58"); const raw = sig ? (bs58.decode ? bs58.decode(sig) : bs58.default.decode(sig)) : new Uint8Array(64);
  const sourceSig = new Uint8Array(64); sourceSig.set(raw.slice(0, 64));
  return { cumulative: c.cumulative, lastUpdate: c.lastUpdate, owned: c.owned, locked: c.locked, minBps: c.minBps, maxBps: c.maxBps,
    targetBps: c.targetBps, targetUtil: c.targetUtil, sourceSlot: BigInt(info.context.slot), sourceSig };
}
export const SOL_CUSTODY = CUSTODIES.SOL;

export async function recordMirror(rec: Keypair, custody: PublicKey = SOL_CUSTODY) {
  const c = devnet();
  const snap = await mainnetSnapshot(custody);
  const sig = await send(c, [dem.mirrorUpdate(rec.publicKey, custody, snap)], [rec]);
  return { sig, snap };
}
export const ata = (mint: PublicKey, owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);
export const ataIx = (payer: PublicKey, mint: PublicKey, owner: PublicKey) => createAssociatedTokenAccountIdempotentInstruction(payer, ata(mint, owner), owner, mint);
export { DEVNET_MUSDC, PM_AMM_PROGRAM, MODE_MIRROR };
