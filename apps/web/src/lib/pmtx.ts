"use client";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { DEVNET_MUSDC, PM_AMM_PROGRAM, pm } from "@demurrage/client";
import { dem } from "./chain";
import { rpcConnection } from "./actor";

type Sdk = typeof import("@pm-amm/sdk");
let sdkP: Promise<Sdk> | null = null;
const sdk = () => (sdkP ??= import("@pm-amm/sdk"));

export const authorityPda = () => dem.pdas.authority();
export async function pmIx() {
  const { PmAmmClient, PROTOCOL_DAO } = await sdk();
  const client = PmAmmClient.readOnly(rpcConnection("devnet"), PM_AMM_PROGRAM, DEVNET_MUSDC);
  return { client, PROTOCOL_DAO };
}

/** ATA creation for the buyer's three accounts plus the two fee recipients (idempotent, cheap). */
export async function ataSetup(payer: PublicKey, market: PublicKey): Promise<TransactionInstruction[]> {
  const { PROTOCOL_DAO } = await pmIx();
  const yes = pm.yesMint(market), no = pm.noMint(market);
  const mk = (mint: PublicKey, owner: PublicKey) => createAssociatedTokenAccountIdempotentInstruction(payer, getAssociatedTokenAddressSync(mint, owner, true), owner, mint);
  return [mk(yes, payer), mk(no, payer), mk(DEVNET_MUSDC, payer), mk(DEVNET_MUSDC, authorityPda()), mk(DEVNET_MUSDC, PROTOCOL_DAO)];
}
export async function buyIx(signer: PublicKey, market: PublicKey, usdcRaw: bigint, minOut: bigint, side: "yes" | "no" = "yes") {
  const { client } = await pmIx();
  return client.ix.swap({ signer, market, direction: side === "yes" ? "usdcToYes" : "usdcToNo", amountIn: usdcRaw, minOutput: minOut, creatorAuthority: authorityPda() });
}
export async function depositIx(signer: PublicKey, market: PublicKey, usdcRaw: bigint) {
  const { client } = await pmIx(); return client.ix.depositLiquidity({ signer, market, amount: usdcRaw });
}
export async function claimIx(signer: PublicKey, market: PublicKey) {
  const { client } = await pmIx(); return client.ix.claimWinnings({ signer, market });
}
export async function holdings(owner: PublicKey, markets: string[]) {
  const c = rpcConnection("devnet");
  const keys = markets.flatMap((m) => { const mk = new PublicKey(m); return [getAssociatedTokenAddressSync(pm.yesMint(mk), owner, true), getAssociatedTokenAddressSync(pm.noMint(mk), owner, true)]; });
  const infos = await c.getMultipleAccountsInfo(keys);
  return markets.map((m, i) => {
    const rd = (a: typeof infos[number]) => (a && a.data.length >= 72 ? Number(Buffer.from(a.data).readBigUInt64LE(64)) : 0);
    return { market: m, yes: rd(infos[i * 2]), no: rd(infos[i * 2 + 1]) };
  });
}
export const musdcBalance = async (owner: PublicKey) => {
  const c = rpcConnection("devnet");
  const t = await c.getTokenAccountBalance(getAssociatedTokenAddressSync(DEVNET_MUSDC, owner)).catch(() => null);
  return Number(t?.value.uiAmount ?? 0);
};
