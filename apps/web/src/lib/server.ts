import "server-only";
import { Connection, PublicKey } from "@solana/web3.js";
import { decodeCustody, CUSTODIES, CUSTODY_LIST, type CustodySymbol } from "@demurrage/jupiter";
import { indexNow, annualBps, utilization, type CurveState } from "@demurrage/core";
import type { Cluster } from "./env";

export const rpcUrl = (c: Cluster) => (c === "mainnet" ? process.env.RPC_MAINNET : process.env.RPC_DEVNET) || (c === "mainnet" ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com");
export const conn = (c: Cluster) => new Connection(rpcUrl(c), "confirmed");

export interface IndexSnapshot {
  symbol: CustodySymbol; custody: string; slot: number; fetchedAt: number;
  cumulative: string; lastUpdate: number; indexNow: string;
  annualBps: number; hourlyBps: number; utilization: number;
  curve: { minBps: number; targetBps: number; maxBps: number; targetUtil: number };
}
export async function readIndexes(): Promise<IndexSnapshot[]> {
  const c = conn("mainnet"); const keys = CUSTODY_LIST.map((s) => CUSTODIES[s]);
  const res = await c.getMultipleAccountsInfoAndContext(keys);
  const now = Math.floor(Date.now() / 1000);
  return CUSTODY_LIST.map((symbol, i) => {
    const info = res.value[i]; if (!info) throw new Error(`custody ${symbol} missing`);
    const st: CurveState = decodeCustody(info.data);
    const rate = annualBps(st) ?? 0;
    return { symbol, custody: CUSTODIES[symbol].toBase58(), slot: res.context.slot, fetchedAt: now, cumulative: st.cumulative.toString(), lastUpdate: Number(st.lastUpdate),
      indexNow: (indexNow(st, BigInt(now)) ?? st.cumulative).toString(), annualBps: rate, hourlyBps: rate / 8760, utilization: utilization(st),
      curve: { minBps: Number(st.minBps), targetBps: Number(st.targetBps), maxBps: Number(st.maxBps), targetUtil: Number(st.targetUtil) / 1e9 } };
  });
}
export const pk = (s: string) => new PublicKey(s);
