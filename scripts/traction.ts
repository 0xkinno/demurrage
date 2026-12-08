/**
 * Traction, read from the chain. Counts distinct wallets other than the team's own that swapped, deposited or claimed on our pm-AMM markets,
 * plus trades, volume and the protocol fee those trades generated. Nothing here is typed by hand.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Connection, PublicKey } from "@solana/web3.js";
import { DemurrageClient, decodeConfig, decodeWindow } from "@demurrage/client";

const ROOT = resolve(import.meta.dirname, "..");
const PM_AMM = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
const DISC = { swap: [248, 198, 158, 145, 225, 117, 135, 200], deposit: [245, 99, 59, 25, 151, 71, 233, 249], claim: [161, 215, 24, 59, 14, 236, 242, 221] };
const SWAP_FEE_BPS = 200; // 2% on USDC to YES or NO, from the pm-AMM documentation and SDK
const eq = (a: Uint8Array, b: number[]) => b.every((x, i) => a[i] === x);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function retry<T>(f: () => Promise<T>): Promise<T> { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i > 5) throw e; await sleep(800 * (i + 1)); } } }

export interface Traction { since: string | null; sinceUnix: number | null; markets: number; trades: number; volumeUsdc: number; feesUsdc: number; deposits: number; depositedUsdc: number; claims: number; wallets: number; nonTeamWallets: number; nonTeamTrades: number; note: string }

export async function traction(c: Connection, programId: PublicKey): Promise<Traction> {
  const team = new Set(Object.values(JSON.parse(readFileSync(resolve(ROOT, "scripts/team-wallets.json"), "utf8")).wallets as Record<string, string>));
  const dem = new DemurrageClient(programId); team.add(dem.pdas.authority().toBase58());
  const cfg = decodeConfig((await retry(() => c.getAccountInfo(dem.pdas.config())))!.data);
  const markets = new Set<string>();
  for (let i = 0; i < Number(cfg.windowCount); i++) { const a = await retry(() => c.getAccountInfo(dem.pdas.window(i))); if (!a) continue; for (const l of decodeWindow(a.data).legs) if (!l.equals(PublicKey.default)) markets.add(l.toBase58()); }
  // first deploy: the oldest transaction that touched the program
  let before: string | undefined; let oldest: number | null = null;
  for (;;) { const s = await retry(() => c.getSignaturesForAddress(programId, { before, limit: 1000 })); if (!s.length) break; oldest = s[s.length - 1].blockTime ?? oldest; before = s[s.length - 1].signature; if (s.length < 1000) break; }
  const sigs = new Set<string>();
  for (const m of markets) { const s = await retry(() => c.getSignaturesForAddress(new PublicKey(m), { limit: 1000 })); s.filter((x) => !x.err).forEach((x) => sigs.add(x.signature)); }
  let trades = 0, volume = 0n, fees = 0n, deposits = 0, depositedAmt = 0n, claims = 0, nonTeamTrades = 0;
  const wallets = new Set<string>(), non = new Set<string>();
  const list = [...sigs];
  for (let i = 0; i < list.length; i += 8) {
    const txs = await Promise.all(list.slice(i, i + 8).map((s) => retry(() => c.getTransaction(s, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }))));
    for (const tx of txs) {
      if (!tx || tx.meta?.err) continue;
      const msg = tx.transaction.message; const keys = msg.getAccountKeys({ accountKeysFromLookups: tx.meta?.loadedAddresses }).staticAccountKeys.concat(tx.meta?.loadedAddresses?.writable ?? [], tx.meta?.loadedAddresses?.readonly ?? []);
      for (const ix of msg.compiledInstructions) {
        if (keys[ix.programIdIndex].toBase58() !== PM_AMM) continue;
        const d = ix.data; const who = keys[ix.accountKeyIndexes[0]].toBase58(); const market = keys[ix.accountKeyIndexes[1]]?.toBase58();
        if (!market || !markets.has(market)) continue;
        const kind = eq(d, DISC.swap) ? "swap" : eq(d, DISC.deposit) ? "deposit" : eq(d, DISC.claim) ? "claim" : null; if (!kind) continue;
        wallets.add(who); const isTeam = team.has(who); if (!isTeam) non.add(who);
        const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
        if (kind === "swap") { trades++; if (!isTeam) nonTeamTrades++; const dir = d[8]; const amt = dv.getBigUint64(9, true); if (dir <= 1) { volume += amt; fees += (amt * BigInt(SWAP_FEE_BPS)) / 10_000n; } }
        if (kind === "deposit") { deposits++; depositedAmt += dv.getBigUint64(8, true); }
        if (kind === "claim") claims++;
      }
    }
  }
  return { since: oldest ? new Date(oldest * 1000).toISOString().slice(0, 10) : null, sinceUnix: oldest, markets: markets.size, trades, volumeUsdc: Number(volume) / 1e6, feesUsdc: Number(fees) / 1e6, deposits, depositedUsdc: Number(depositedAmt) / 1e6, claims, wallets: wallets.size, nonTeamWallets: non.size, nonTeamTrades,
    note: "Distinct wallets other than the team's, counted from swap, deposit_liquidity and claim_winnings instructions on our markets. Volume counts USDC into YES or NO. Fee is the 2% pm-AMM swap fee on that volume." };
}
