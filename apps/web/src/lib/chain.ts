import { Connection, PublicKey } from "@solana/web3.js";
import { DemurrageClient, decodeConfig, decodeWindow, decodeMirror, decodePmMarket, decodePmGroup, type WindowAccount } from "@demurrage/client";
import { priceYes, realizedBps, bandOf, indexNow, type CurveState } from "@demurrage/core";
import { symbolOf } from "@demurrage/jupiter";
import { DEMURRAGE_PROGRAM_ID } from "./env";

export const dem = new DemurrageClient(DEMURRAGE_PROGRAM_ID);

export interface LegView { index: number; market: string; priceYes: number; resolved: boolean; won: boolean | null; endTs: number; lZero: number; pricing: { lZero: number; reserveYes: number; reserveNo: number; lastAccrualTs: number; endTs: number } | null }
export interface WindowView {
  id: number; groupId: string; custody: string; symbol: string; indexAccount: string; collateralMint: string; group: string; opener: string;
  startTs: number; endTs: number; iStart: string; legCount: number; edges: number[]; legs: LegView[]; legsAttached: number;
  settled: boolean; tSettle: number; iEnd: string; realizedBps: number; winningLeg: number; groupResolved: boolean; groupWinningLeg: number;
  ifSettledNow?: { realizedBps: number; band: number; iNow: string } | null;
}
export interface Snapshot { deployed: boolean; mode: number | null; paused: boolean; windowCount: number; windows: WindowView[]; mirror: MirrorView | null; fetchedAt: number }
export interface MirrorView { custody: string; cumulative: string; lastUpdate: number; owned: string; locked: string; minBps: number; maxBps: number; targetBps: number; targetUtil: string;
  sourceSlot: number; sourceSig: string; recordedAt: number }

const SOL_CUSTODY = new PublicKey("7xS2gz2bTp3fwCC7knJvUWTEU9Tycczu6VhJYKgi1wdz");
const b58 = (b: Uint8Array) => { try { return new PublicKey(b).toBase58(); } catch { return ""; } };

export function curveFromMirror(m: ReturnType<typeof decodeMirror>): CurveState {
  return { cumulative: m.cumulative, lastUpdate: m.lastUpdate, owned: m.owned, locked: m.locked, minBps: m.minBps, maxBps: m.maxBps, targetBps: m.targetBps, targetUtil: m.targetUtil };
}

export async function readSnapshot(c: Connection, now = Math.floor(Date.now() / 1000), limit = 24): Promise<Snapshot> {
  const base: Snapshot = { deployed: false, mode: null, paused: false, windowCount: 0, windows: [], mirror: null, fetchedAt: now };
  const prog = await c.getAccountInfo(DEMURRAGE_PROGRAM_ID);
  if (!prog?.executable) return base;
  const cfgAcc = await c.getAccountInfo(dem.pdas.config());
  if (!cfgAcc) return { ...base, deployed: true };
  const cfg = decodeConfig(cfgAcc.data);
  const count = Number(cfg.windowCount);
  const mAcc = await c.getAccountInfo(dem.pdas.mirror(SOL_CUSTODY));
  const mirror = mAcc ? decodeMirror(mAcc.data) : null;
  const ids: number[] = []; for (let i = count - 1; i >= 0 && ids.length < limit; i--) ids.push(i);
  const winAccs = ids.length ? await c.getMultipleAccountsInfo(ids.map((i) => dem.pdas.window(i))) : [];
  const wins: WindowAccount[] = winAccs.map((a) => decodeWindow(a!.data));
  const mirrorKeys = [...new Set(wins.map((w) => w.indexAccount.toBase58()))];
  const mirrorAccs = mirrorKeys.length ? await c.getMultipleAccountsInfo(mirrorKeys.map((k) => new PublicKey(k))) : [];
  const mirrorMap = new Map<string, ReturnType<typeof decodeMirror>>();
  mirrorKeys.forEach((k, i) => { const a = mirrorAccs[i]; if (a) mirrorMap.set(k, decodeMirror(a.data)); });
  const groupKeys = wins.map((w) => w.group);
  const legKeys = wins.flatMap((w) => w.legs.filter((l) => !l.equals(PublicKey.default)));
  const [groupAccs, legAccs] = await Promise.all([groupKeys.length ? c.getMultipleAccountsInfo(groupKeys) : [], legKeys.length ? c.getMultipleAccountsInfo(legKeys) : []]);
  const legMap = new Map<string, ReturnType<typeof decodePmMarket>>();
  legKeys.forEach((k, i) => { const a = legAccs[i]; if (a) legMap.set(k.toBase58(), decodePmMarket(a.data)); });
  const windows: WindowView[] = wins.map((w, wi) => {
    const g = groupAccs[wi] ? decodePmGroup(groupAccs[wi]!.data) : null;
    const legs: LegView[] = w.legs.map((k, i) => {
      const m = legMap.get(k.toBase58());
      return { index: i, market: k.equals(PublicKey.default) ? "" : k.toBase58(), priceYes: m ? priceYes(m, now) : 1 / w.legCount, resolved: !!m?.resolved,
        won: m?.resolved ? m.winningSide === 1 : null, endTs: m?.endTs ?? Number(w.endTs), lZero: m?.lZero ?? 0,
        pricing: m ? { lZero: m.lZero, reserveYes: m.reserveYes, reserveNo: m.reserveNo, lastAccrualTs: m.lastAccrualTs, endTs: m.endTs } : null };
    });
    let ifSettledNow: WindowView["ifSettledNow"] = null;
    const wMirror = mirrorMap.get(w.indexAccount.toBase58());
    if (!w.settled && wMirror) {
      const st = curveFromMirror(wMirror); const iNow = indexNow(st, BigInt(now));
      const r = iNow !== null ? realizedBps(w.iStart, iNow, w.startTs, BigInt(now)) : null;
      if (iNow !== null && r !== null) ifSettledNow = { realizedBps: Number(r), band: bandOf(r, w.edges), iNow: iNow.toString() };
    }
    return { id: Number(w.windowId), groupId: w.groupId.toString(), custody: w.custody.toBase58(), symbol: symbolOf(w.custody.toBase58()) ?? "custody", indexAccount: w.indexAccount.toBase58(), collateralMint: w.collateralMint.toBase58(),
      group: w.group.toBase58(), opener: w.opener.toBase58(), startTs: Number(w.startTs), endTs: Number(w.endTs), iStart: w.iStart.toString(), legCount: w.legCount, edges: w.edges,
      legs, legsAttached: w.legsAttached, settled: w.settled, tSettle: Number(w.tSettle), iEnd: w.iEnd.toString(), realizedBps: Number(w.realizedBps), winningLeg: w.winningLeg,
      groupResolved: !!g?.resolved, groupWinningLeg: g?.winningLeg ?? 255, ifSettledNow };
  });
  return { deployed: true, mode: cfg.mode, paused: cfg.paused, windowCount: count, windows, mirror: mirror ? {
    custody: mirror.custody.toBase58(), cumulative: mirror.cumulative.toString(), lastUpdate: Number(mirror.lastUpdate), owned: mirror.owned.toString(), locked: mirror.locked.toString(),
    minBps: Number(mirror.minBps), maxBps: Number(mirror.maxBps), targetBps: Number(mirror.targetBps), targetUtil: mirror.targetUtil.toString(), sourceSlot: Number(mirror.sourceSlot),
    sourceSig: Buffer.from(mirror.sourceSig).toString("hex"), recordedAt: Number(mirror.recordedAt) } : null, fetchedAt: now };
}
void b58;
