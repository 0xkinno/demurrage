import { PublicKey, SystemProgram, TransactionInstruction, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";

export const PM_AMM_PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const METAPLEX_PROGRAM = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
export const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const DEVNET_MUSDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const MAINNET_USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

export const MODE_JUPITER = 0;
export const MODE_MIRROR = 1;
export const MAX_LEGS = 8;

const enc = new TextEncoder();
const u64le = (n: bigint | number) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const i64le = (n: bigint | number) => { const b = Buffer.alloc(8); b.writeBigInt64LE(BigInt(n)); return b; };
const u128le = (n: bigint) => { const b = Buffer.alloc(16); b.writeBigUInt64LE(n & 0xffffffffffffffffn); b.writeBigUInt64LE(n >> 64n, 8); return b; };
const u32le = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };

export const DISC = {
  init_config: [23, 235, 115, 232, 168, 96, 1, 231], fund_authority: [47, 149, 183, 194, 179, 10, 73, 145],
  open_window: [51, 40, 53, 181, 170, 43, 128, 168], add_leg: [145, 145, 38, 60, 188, 195, 243, 248],
  settle: [175, 42, 185, 87, 144, 131, 102, 212], cascade: [118, 207, 208, 191, 130, 15, 238, 55],
  mirror_update: [61, 118, 158, 228, 111, 195, 126, 125], set_paused: [91, 60, 125, 192, 176, 225, 166, 218],
} as const;
export const EVENT_SETTLED = "e8d228118e7c91ee";
export const EVENT_OPENED = "a6ac61094d4cbd6d";

export class Pdas {
  constructor(public programId: PublicKey) {}
  config = () => PublicKey.findProgramAddressSync([enc.encode("config")], this.programId)[0];
  authority = () => PublicKey.findProgramAddressSync([enc.encode("auth")], this.programId)[0];
  window = (id: bigint | number) => PublicKey.findProgramAddressSync([enc.encode("window"), u64le(id)], this.programId)[0];
  mirror = (custody: PublicKey) => PublicKey.findProgramAddressSync([enc.encode("mirror"), custody.toBuffer()], this.programId)[0];
}

/** pm-AMM PDAs (seeds from the pm-AMM program source). */
export const pm = {
  group: (groupId: bigint | number) => PublicKey.findProgramAddressSync([enc.encode("group"), u64le(groupId)], PM_AMM_PROGRAM)[0],
  market: (marketId: bigint | number) => PublicKey.findProgramAddressSync([enc.encode("market"), u64le(marketId)], PM_AMM_PROGRAM)[0],
  yesMint: (m: PublicKey) => PublicKey.findProgramAddressSync([enc.encode("yes_mint"), m.toBuffer()], PM_AMM_PROGRAM)[0],
  noMint: (m: PublicKey) => PublicKey.findProgramAddressSync([enc.encode("no_mint"), m.toBuffer()], PM_AMM_PROGRAM)[0],
  vault: (m: PublicKey) => PublicKey.findProgramAddressSync([enc.encode("vault"), m.toBuffer()], PM_AMM_PROGRAM)[0],
  metadata: (mint: PublicKey) => PublicKey.findProgramAddressSync([enc.encode("metadata"), METAPLEX_PROGRAM.toBuffer(), mint.toBuffer()], METAPLEX_PROGRAM)[0],
  lp: (market: PublicKey, owner: PublicKey) => PublicKey.findProgramAddressSync([enc.encode("lp"), market.toBuffer(), owner.toBuffer()], PM_AMM_PROGRAM)[0],
};

const meta = (pubkey: PublicKey, isWritable = false, isSigner = false) => ({ pubkey, isWritable, isSigner });
const ix = (programId: PublicKey, disc: readonly number[], data: Buffer[], keys: ReturnType<typeof meta>[]) =>
  new TransactionInstruction({ programId, keys, data: Buffer.concat([Buffer.from(disc), ...data]) });

export class DemurrageClient {
  pdas: Pdas;
  constructor(public programId: PublicKey) { this.pdas = new Pdas(programId); }

  initConfig(admin: PublicKey, mode: number, recorder: PublicKey, allowlist: PublicKey[]) {
    if (allowlist.length !== 5) throw new Error("allowlist must have 5 entries");
    return ix(this.programId, DISC.init_config, [Buffer.from([mode]), recorder.toBuffer(), ...allowlist.map((a) => a.toBuffer())],
      [meta(admin, true, true), meta(this.pdas.config(), true), meta(SystemProgram.programId)]);
  }
  fundAuthority(payer: PublicKey, lamports: bigint | number) {
    return ix(this.programId, DISC.fund_authority, [u64le(lamports)],
      [meta(payer, true, true), meta(this.pdas.config()), meta(this.pdas.authority(), true), meta(SystemProgram.programId)]);
  }
  openWindow(p: { opener: PublicKey; windowId: bigint | number; groupId: bigint | number; duration: number; edges: number[]; name: string;
    indexAccount: PublicKey; collateralMint: PublicKey }) {
    const name = Buffer.from(p.name);
    return ix(this.programId, DISC.open_window,
      [u64le(p.windowId), u64le(p.groupId), i64le(p.duration), u32le(p.edges.length), ...p.edges.map(u32le), u32le(name.length), name],
      [meta(p.opener, true, true), meta(this.pdas.config(), true), meta(this.pdas.window(p.windowId), true), meta(this.pdas.authority(), true),
        meta(p.indexAccount), meta(p.collateralMint), meta(pm.group(p.groupId), true), meta(PM_AMM_PROGRAM), meta(SystemProgram.programId)]);
  }
  addLeg(p: { caller: PublicKey; windowId: bigint | number; groupId: bigint | number; legIndex: number; marketId: bigint | number; collateralMint: PublicKey }) {
    const market = pm.market(p.marketId), yes = pm.yesMint(market), no = pm.noMint(market);
    return ix(this.programId, DISC.add_leg, [u64le(p.windowId), Buffer.from([p.legIndex]), u64le(p.marketId)],
      [meta(p.caller, true, true), meta(this.pdas.window(p.windowId), true), meta(this.pdas.authority(), true), meta(pm.group(p.groupId), true),
        meta(market, true), meta(p.collateralMint), meta(yes, true), meta(no, true), meta(pm.vault(market), true),
        meta(pm.metadata(yes), true), meta(pm.metadata(no), true), meta(METAPLEX_PROGRAM), meta(TOKEN_PROGRAM), meta(SYSVAR_RENT_PUBKEY),
        meta(PM_AMM_PROGRAM), meta(SystemProgram.programId)]);
  }
  settle(p: { settler: PublicKey; windowId: bigint | number; groupId: bigint | number; indexAccount: PublicKey }) {
    return ix(this.programId, DISC.settle, [u64le(p.windowId)],
      [meta(p.settler, false, true), meta(this.pdas.config()), meta(this.pdas.window(p.windowId), true), meta(this.pdas.authority()),
        meta(pm.group(p.groupId), true), meta(p.indexAccount), meta(PM_AMM_PROGRAM)]);
  }
  cascade(p: { windowId: bigint | number; groupId: bigint | number; legIndex: number; market: PublicKey }) {
    return ix(this.programId, DISC.cascade, [u64le(p.windowId), Buffer.from([p.legIndex])],
      [meta(this.pdas.window(p.windowId)), meta(pm.group(p.groupId)), meta(p.market, true), meta(PM_AMM_PROGRAM)]);
  }
  mirrorUpdate(recorder: PublicKey, custody: PublicKey, s: MirrorSnap) {
    return ix(this.programId, DISC.mirror_update,
      [custody.toBuffer(), u128le(s.cumulative), i64le(s.lastUpdate), u64le(s.owned), u64le(s.locked), u64le(s.minBps), u64le(s.maxBps),
        u64le(s.targetBps), u64le(s.targetUtil), u64le(s.sourceSlot), Buffer.from(s.sourceSig)],
      [meta(recorder, true, true), meta(this.pdas.config()), meta(this.pdas.mirror(custody), true), meta(SystemProgram.programId)]);
  }
  setPaused(admin: PublicKey, paused: boolean) {
    return ix(this.programId, DISC.set_paused, [Buffer.from([paused ? 1 : 0])], [meta(admin, false, true), meta(this.pdas.config(), true)]);
  }
}

export interface MirrorSnap { cumulative: bigint; lastUpdate: bigint; owned: bigint; locked: bigint; minBps: bigint; maxBps: bigint;
  targetBps: bigint; targetUtil: bigint; sourceSlot: bigint; sourceSig: Uint8Array }

// ------------------------------------------------------------------ decoders
class Reader {
  o = 8;
  d: DataView;
  constructor(public b: Uint8Array) { this.d = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  pk() { const k = new PublicKey(this.b.slice(this.o, this.o + 32)); this.o += 32; return k; }
  u8() { return this.b[this.o++]; }
  u32() { const v = this.d.getUint32(this.o, true); this.o += 4; return v; }
  u64() { const v = this.d.getBigUint64(this.o, true); this.o += 8; return v; }
  i64() { const v = this.d.getBigInt64(this.o, true); this.o += 8; return v; }
  u128() { const lo = this.d.getBigUint64(this.o, true), hi = this.d.getBigUint64(this.o + 8, true); this.o += 16; return lo | (hi << 64n); }
  bytes(n: number) { const v = this.b.slice(this.o, this.o + n); this.o += n; return v; }
}

export interface ConfigAccount { admin: PublicKey; mode: number; recorder: PublicKey; allowlist: PublicKey[]; paused: boolean; windowCount: bigint }
export function decodeConfig(data: Uint8Array): ConfigAccount {
  const r = new Reader(data);
  return { admin: r.pk(), mode: r.u8(), recorder: r.pk(), allowlist: Array.from({ length: 5 }, () => r.pk()), paused: r.u8() === 1, windowCount: r.u64() };
}

export interface WindowAccount {
  windowId: bigint; groupId: bigint; custody: PublicKey; indexAccount: PublicKey; collateralMint: PublicKey; group: PublicKey; opener: PublicKey;
  startTs: bigint; endTs: bigint; iStart: bigint; legCount: number; edges: number[]; legs: PublicKey[]; legsAttached: number;
  settled: boolean; tSettle: bigint; iEnd: bigint; realizedBps: bigint; winningLeg: number;
}
export function decodeWindow(data: Uint8Array): WindowAccount {
  const r = new Reader(data);
  const w: any = { windowId: r.u64(), groupId: r.u64(), custody: r.pk(), indexAccount: r.pk(), collateralMint: r.pk(), group: r.pk(), opener: r.pk(),
    startTs: r.i64(), endTs: r.i64(), iStart: r.u128(), legCount: r.u8() };
  const edges = Array.from({ length: MAX_LEGS - 1 }, () => r.u32());
  w.edges = edges.slice(0, w.legCount - 1);
  w.legs = Array.from({ length: MAX_LEGS }, () => r.pk()).slice(0, w.legCount);
  w.legsAttached = r.u8(); w.settled = r.u8() === 1; w.tSettle = r.i64(); w.iEnd = r.u128(); w.realizedBps = r.u64(); w.winningLeg = r.u8();
  return w as WindowAccount;
}

export interface MirrorAccount { custody: PublicKey; cumulative: bigint; lastUpdate: bigint; owned: bigint; locked: bigint; minBps: bigint; maxBps: bigint;
  targetBps: bigint; targetUtil: bigint; sourceSlot: bigint; sourceSig: Uint8Array; recordedAt: bigint }
export function decodeMirror(data: Uint8Array): MirrorAccount {
  const r = new Reader(data);
  return { custody: r.pk(), cumulative: r.u128(), lastUpdate: r.i64(), owned: r.u64(), locked: r.u64(), minBps: r.u64(), maxBps: r.u64(),
    targetBps: r.u64(), targetUtil: r.u64(), sourceSlot: r.u64(), sourceSig: r.bytes(64), recordedAt: r.i64() };
}

/** Decode a `Settled` event from a "Program data: <base64>" log line. */
export interface SettledEvent { windowId: bigint; iStart: bigint; iEnd: bigint; tStart: bigint; tSettle: bigint; realizedBps: bigint; winningLeg: number }
export function decodeSettledLog(b64: string): SettledEvent | null {
  const raw = Buffer.from(b64, "base64");
  if (raw.subarray(0, 8).toString("hex") !== EVENT_SETTLED) return null;
  const r = new Reader(raw);
  return { windowId: r.u64(), iStart: r.u128(), iEnd: r.u128(), tStart: r.i64(), tSettle: r.i64(), realizedBps: r.u64(), winningLeg: r.u8() };
}
/** Named program errors, same order and numbering as the program's error enum (6000 + index). */
export const ERRORS = ["Paused","BadWindowId","BadDuration","BadEdges","AuthorityUnderfunded","CustodyNotAllowed","WrongOwner","IndexUnavailable","IndexMismatch",
  "GroupMismatch","MintMismatch","AlreadySettled","NotSettled","NotExpired","LegsIncomplete","BadLegIndex","LegExists","IndexWentBackwards","Math","MirrorDisabled",
  "NotRecorder","StaleMirror","BadMode"];
export const errorName = (code: number) => (code >= 6000 && code - 6000 < ERRORS.length ? ERRORS[code - 6000] : `Custom(${code})`);

// ------------------------------------------------------------------ pm-AMM account decoders (offsets from the pm-AMM IDL)
const dvOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u128At = (d: DataView, o: number) => d.getBigUint64(o, true) | (d.getBigUint64(o + 8, true) << 64n);
const fx = (v: bigint) => Number(v) / 2 ** 48; // I80F48 raw bits to float

export interface PmMarket {
  authority: PublicKey; marketId: bigint; collateralMint: PublicKey; yesMint: PublicKey; noMint: PublicKey; vault: PublicKey;
  startTs: number; endTs: number; lZero: number; reserveYes: number; reserveNo: number; lastAccrualTs: number;
  resolved: boolean; winningSide: number; initialPriceBps: number; group: PublicKey;
}
export function decodePmMarket(data: Uint8Array): PmMarket {
  const d = dvOf(data); const pk = (o: number) => new PublicKey(data.slice(o, o + 32));
  return { authority: pk(8), marketId: d.getBigUint64(40, true), collateralMint: pk(48), yesMint: pk(80), noMint: pk(112), vault: pk(144),
    startTs: Number(d.getBigInt64(176, true)), endTs: Number(d.getBigInt64(184, true)),
    lZero: fx(u128At(d, 192)), reserveYes: fx(u128At(d, 208)), reserveNo: fx(u128At(d, 224)), lastAccrualTs: Number(d.getBigInt64(240, true)),
    resolved: data[312] === 1, winningSide: data[313], initialPriceBps: d.getUint16(379, true), group: pk(381) };
}
export interface PmGroup { authority: PublicKey; groupId: bigint; startTs: number; endTs: number; legCount: number; legs: PublicKey[]; resolved: boolean; winningLeg: number }
export function decodePmGroup(data: Uint8Array): PmGroup {
  const d = dvOf(data); const pk = (o: number) => new PublicKey(data.slice(o, o + 32)); const n = data[64];
  return { authority: pk(8), groupId: d.getBigUint64(40, true), startTs: Number(d.getBigInt64(48, true)), endTs: Number(d.getBigInt64(56, true)),
    legCount: n, legs: Array.from({ length: n }, (_, i) => pk(65 + 32 * i)), resolved: data[1089] === 1, winningLeg: data[1090] };
}
