import { PublicKey } from "@solana/web3.js";
import type { CurveState } from "@demurrage/core";

export const JUPITER_PERPS = new PublicKey("PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu");
export const CUSTODIES = {
  SOL: new PublicKey("7xS2gz2bTp3fwCC7knJvUWTEU9Tycczu6VhJYKgi1wdz"),
  ETH: new PublicKey("AQCGyheWPLeo6Qp9WpYS9m3Qj479t7R636N9ey1rEjEn"),
  BTC: new PublicKey("5Pv3gM9JrFFH883SWAhvJC9RPYmo8UNxuFtv5bMMALkm"),
  USDC: new PublicKey("G18jKKXQwBbrHeiK3C9MRXhkHsLHf7XgCSisykV46EZa"),
  USDT: new PublicKey("4vkNeXiYEUizLdrpdPS1eC2mccyM4NUPRtERrk6ZETkk"),
} as const;
export type CustodySymbol = keyof typeof CUSTODIES;
export const CUSTODY_LIST: CustodySymbol[] = ["SOL", "ETH", "BTC", "USDC", "USDT"];
export const symbolOf = (k: string): CustodySymbol | null => CUSTODY_LIST.find((s) => CUSTODIES[s].toBase58() === k) ?? null;

export const CUSTODY_DISC = "01b830515d833f91";
export const POSITION_DISC = "aabc8fe47a40f7d0";
export const CUSTODY_MIN_LEN = 1117;
// Byte offsets inside the Custody account (from the on-chain IDL field order).
export const OFF = { mint: 40, decimals: 104, owned: 222, locked: 230, cum: 262, lastUpdate: 278, hourlyDbps: 286, jump: 352 } as const;

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u128 = (d: DataView, o: number) => d.getBigUint64(o, true) | (d.getBigUint64(o + 8, true) << 64n);

export interface Custody extends CurveState { mint: string; decimals: number }

export function decodeCustody(data: Uint8Array): Custody {
  if (data.length < CUSTODY_MIN_LEN || hex(data.subarray(0, 8)) !== CUSTODY_DISC) throw new Error("not a Jupiter custody account");
  const d = dv(data);
  return {
    mint: new PublicKey(data.subarray(OFF.mint, OFF.mint + 32)).toBase58(),
    decimals: data[OFF.decimals],
    owned: d.getBigUint64(OFF.owned, true),
    locked: d.getBigUint64(OFF.locked, true),
    cumulative: u128(d, OFF.cum),
    lastUpdate: d.getBigInt64(OFF.lastUpdate, true),
    minBps: d.getBigUint64(OFF.jump, true),
    maxBps: d.getBigUint64(OFF.jump + 8, true),
    targetBps: d.getBigUint64(OFF.jump + 16, true),
    targetUtil: d.getBigUint64(OFF.jump + 24, true),
  };
}

/**
 * Position account (Anchor): disc 8 | owner 32 | pool 32 | custody 32 | collateralCustody 32 |
 * openTime i64 | updateTime i64 | side u8 | price u64 | sizeUsd u64 | collateralUsd u64 |
 * realisedPnlUsd i64 | cumulativeInterestSnapshot u128 | ...
 */
export interface Position {
  owner: string; pool: string; custody: string; collateralCustody: string;
  openTime: number; updateTime: number; side: "long" | "short";
  entryPrice: number; sizeUsd: number; collateralUsd: number; realisedPnlUsd: number;
  cumulativeInterestSnapshot: bigint;
}
export function decodePosition(data: Uint8Array): Position | null {
  if (data.length < 8 + 32 * 4 + 8 * 2 + 1 + 8 * 4 + 16 || hex(data.subarray(0, 8)) !== POSITION_DISC) return null;
  const d = dv(data); let o = 8;
  const pk = () => { const k = new PublicKey(data.subarray(o, o + 32)).toBase58(); o += 32; return k; };
  const owner = pk(), pool = pk(), custody = pk(), collateralCustody = pk();
  const openTime = Number(d.getBigInt64(o, true)); o += 8;
  const updateTime = Number(d.getBigInt64(o, true)); o += 8;
  const side = data[o] === 1 ? "long" : "short"; o += 1;
  const entryPrice = Number(d.getBigUint64(o, true)) / 1e6; o += 8;
  const sizeUsd = Number(d.getBigUint64(o, true)) / 1e6; o += 8;
  const collateralUsd = Number(d.getBigUint64(o, true)) / 1e6; o += 8;
  const realisedPnlUsd = Number(d.getBigInt64(o, true)) / 1e6; o += 8;
  const cumulativeInterestSnapshot = u128(d, o);
  return { owner, pool, custody, collateralCustody, openTime, updateTime, side, entryPrice, sizeUsd, collateralUsd, realisedPnlUsd, cumulativeInterestSnapshot };
}
