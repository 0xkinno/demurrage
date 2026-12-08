import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Keypair, PublicKey } from "@solana/web3.js";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { bandOf, indexNow, realizedBps, quoteBuy, fixedToNumber, type CurveState } from "@demurrage/core";
import { decodeCustody, CUSTODIES } from "@demurrage/jupiter";
import { MODE_JUPITER, MODE_MIRROR, pm, decodeSettledLog, decodeConfig, decodePmMarket, type MirrorSnap } from "@demurrage/client";
import { createRequire } from "node:module";
const { i80f48ToNumber: i80 } = createRequire(import.meta.url)("@pm-amm/sdk/math") as { i80f48ToNumber: (x: any) => number };
import { Fork, ROOT, JUP, PROGRAM_KEY, PROTOCOL_DAO } from "./harness";

const EDGES = [1250, 2500, 5000]; // four bands: <12.5%, 12.5 to 25, 25 to 50, 50% and above (annual)
const DURATION = 7 * 86400;
const results: Record<string, unknown> = { cluster: "mainnet fork (LiteSVM)", programs: { pmAmm: "mainnet binary", metaplex: "mainnet binary", jupiter: "real SOL custody bytes" }, cu: {}, tx: {}, sweep: [], refusals: [] };

const admin = Keypair.generate(), opener = Keypair.generate(), outsider = Keypair.generate(), lp = Keypair.generate(), trader = Keypair.generate(), recorder = Keypair.generate();
let f: Fork; let sol: PublicKey; let usdcCustody: PublicKey; let authority: PublicKey; let nextMarket = 9_000_000_000n;

function must(r: { ok: boolean; errName: string | null; logs: string[] }, what: string) {
  if (!r.ok) throw new Error(`${what} failed: ${r.errName}\n${r.logs.slice(-12).join("\n")}`);
}
const custodyState = (key: PublicKey): CurveState => decodeCustody(f.custodyBytes(key));

/** Rewrite the cumulative index (and last_update) of the cloned custody account. */
function setIndex(key: PublicKey, cumulative: bigint, lastUpdate: number) {
  const d = f.custodyBytes(key);
  d.writeBigUInt64LE(cumulative & 0xffffffffffffffffn, 262); d.writeBigUInt64LE(cumulative >> 64n, 270);
  d.writeBigInt64LE(BigInt(lastUpdate), 278);
  f.setAccountRaw(key, JUP, d);
}

async function openWindow(opts: { duration?: number; edges?: number[]; indexAccount?: PublicKey } = {}) {
  const cfg = decodeConfig(Buffer.from(f.svm.getAccount(f.dem.pdas.config())!.data));
  const id = Number(cfg.windowCount); const groupId = 7_000_000_000n + BigInt(id);
  const ix = f.dem.openWindow({ opener: opener.publicKey, windowId: id, groupId, duration: opts.duration ?? DURATION, edges: opts.edges ?? EDGES,
    name: `Demurrage SOL borrow cap w${id}`, indexAccount: opts.indexAccount ?? sol, collateralMint: f.mint });
  const r = f.send([ix], [opener]);
  return { id, groupId, r };
}
async function addLegs(id: number, groupId: bigint, count = 4) {
  const sigs: ReturnType<Fork["send"]>[] = [];
  for (let i = 0; i < count; i++) {
    const r = f.send([f.dem.addLeg({ caller: opener.publicKey, windowId: id, groupId, legIndex: i, marketId: nextMarket++, collateralMint: f.mint })], [opener]);
    must(r, `add_leg ${i}`); sigs.push(r);
  }
  return sigs;
}
async function seedAndTrade(id: number, buyLegs: number[], usdc = 20_000_000n) {
  const w = f.window(id);
  for (let i = 0; i < w.legCount; i++) {
    const market = w.legs[i];
    const dep = await f.pm.ix.depositLiquidity({ signer: lp.publicKey, market, amount: 50_000_000n });
    must(f.send([dep], [lp]), `deposit leg ${i}`);
  }
  const out: Record<number, bigint> = {};
  for (const i of buyLegs) {
    const market = w.legs[i]; const yes = pm.yesMint(market), no = pm.noMint(market);
    const swap = await f.pm.ix.swap({ signer: trader.publicKey, market, direction: "usdcToYes", amountIn: usdc, minOutput: 1n, creatorAuthority: authority });
    const before = f.tokenBalance(trader.publicKey, yes);
    must(f.send([f.ataIx(trader.publicKey, yes, trader.publicKey), f.ataIx(trader.publicKey, no, trader.publicKey), swap], [trader]), `swap leg ${i}`);
    out[i] = f.tokenBalance(trader.publicKey, yes) - before;
  }
  return out;
}

beforeAll(() => {
  f = new Fork();
  for (const k of [admin, opener, outsider, lp, trader, recorder]) f.fund(k, 100);
  sol = f.loadCustody("SOL"); usdcCustody = f.loadCustody("USDC");
  authority = f.dem.pdas.authority();
  f.setToken(lp.publicKey, f.mint, 5_000_000_000n); f.setToken(trader.publicKey, f.mint, 5_000_000_000n);
  f.setToken(PROTOCOL_DAO, f.mint, 0n, true); f.setToken(authority, f.mint, 0n, true);
  const allow = [CUSTODIES.SOL, CUSTODIES.ETH, CUSTODIES.BTC, CUSTODIES.USDC, CUSTODIES.USDT];
  must(f.send([f.dem.initConfig(admin.publicKey, MODE_JUPITER, recorder.publicKey, allow)], [admin]), "init_config");
  must(f.send([f.dem.fundAuthority(opener.publicKey, 20_000_000_000)], [opener]), "fund_authority");
});

describe("mainnet fork: real pm-AMM + Metaplex binaries, real Jupiter custody bytes", () => {
  it("init_config refuses a second call", () => {
    const r = f.send([f.dem.initConfig(admin.publicKey, MODE_JUPITER, recorder.publicKey, [CUSTODIES.SOL, CUSTODIES.ETH, CUSTODIES.BTC, CUSTODIES.USDC, CUSTODIES.USDT])], [admin]);
    expect(r.ok).toBe(false); results.refusals = [...(results.refusals as any[]), { case: "second init_config", err: "account already in use" }];
  });

  it("opens a window by CPI (group created by the Authority PDA) and attaches four band legs", async () => {
    const authBefore = BigInt(f.svm.getBalance(authority) ?? 0n);
    const { id, groupId, r } = await openWindow(); must(r, "open_window");
    (results.cu as any).open_window = r.cu; (results.tx as any).open_window = { bytes: r.size };
    const legs = await addLegs(id, groupId);
    (results.cu as any).add_leg = legs.map((l) => l.cu); (results.tx as any).add_leg = { bytes: legs[0].size };
    const rentLamports = authBefore - BigInt(f.svm.getBalance(authority) ?? 0n);
    (results as any).rentPerWindowLamports = rentLamports.toString();
    const w = f.window(id);
    expect(w.legsAttached).toBe(4); expect(w.legCount).toBe(4); expect(w.edges).toEqual(EDGES);
    expect(w.iStart).toBe(indexNow(custodyState(sol), BigInt(f.now))!);
    expect(w.opener.toBase58()).toBe(opener.publicKey.toBase58());
  });

  it("sweeps every band: tampered custody index lands the realized rate in each band, anyone settles, the PDA resolves, trader claims", async () => {
    const targets = [600n, 1800n, 3500n, 8000n];
    for (let band = 0; band < 4; band++) {
      const { id, groupId, r } = await openWindow(); must(r, "open");
      await addLegs(id, groupId);
      const bought = await seedAndTrade(id, [band, (band + 1) % 4]);
      const w0 = f.window(id);
      f.warp(DURATION + 90); // settle lag of 90 s
      const dt = BigInt(f.now) - w0.startTs;
      const needed = (targets[band] * 1_000_000_000n * dt) / (10_000n * 31_536_000n);
      setIndex(sol, w0.iStart + needed, f.now);
      const expectR = realizedBps(w0.iStart, w0.iStart + needed, w0.startTs, BigInt(f.now))!;
      expect(bandOf(expectR, EDGES)).toBe(band);

      const settle = f.dem.settle({ settler: outsider.publicKey, windowId: id, groupId, indexAccount: sol });
      const s = f.send([settle], [outsider]); must(s, "settle");
      const w = f.window(id);
      expect(w.settled).toBe(true); expect(w.winningLeg).toBe(band); expect(w.realizedBps).toBe(expectR);
      const evLine = s.logs.find((l) => l.startsWith("Program data: "))!;
      const ev = decodeSettledLog(evLine.slice("Program data: ".length))!;
      expect(ev.winningLeg).toBe(band); expect(ev.realizedBps).toBe(expectR);
      // resolve_group was signed by the Authority PDA, never by the settler
      expect(s.logs.join("\n")).toContain("resolved: winning_leg=" + band);

      for (let i = 0; i < 4; i++) must(f.send([f.dem.cascade({ windowId: id, groupId, legIndex: i, market: w.legs[i] })], [outsider]), `cascade ${i}`);
      const winMarket = w.legs[band]; const yes = pm.yesMint(winMarket);
      const claim = await f.pm.ix.claimWinnings({ signer: trader.publicKey, market: winMarket });
      const before = f.tokenBalance(trader.publicKey, f.mint);
      must(f.send([claim], [trader]), "claim");
      const paid = f.tokenBalance(trader.publicKey, f.mint) - before;
      expect(paid).toBeGreaterThan(0n);
      (results.sweep as any[]).push({ band, targetBps: Number(targets[band]), realizedBps: Number(w.realizedBps), settleCu: s.cu, settleTxBytes: s.size,
        yesTokensBought: bought[band].toString(), claimedBaseUnits: paid.toString(), lagSeconds: Number(w.tSettle - w.endTs),
        window: id, iStart: w.iStart.toString(), iEnd: w.iEnd.toString(), tStart: Number(w.startTs), tSettle: Number(w.tSettle), edges: w.edges, settleSig: s.sig });
      (results.cu as any).settle = s.cu; (results.tx as any).settle = { bytes: s.size };
      const rk = ((results as any).resolver ??= { authorityPda: authority.toBase58(), authorityIsOnCurve: PublicKey.isOnCurve(authority.toBytes()), settles: 0, settlesSignedByAuthority: 0, settlerWasNeverProgramKey: true });
      rk.settles += 1; if (s.signers.includes(authority.toBase58())) rk.settlesSignedByAuthority += 1;
      if (s.signers.includes(admin.publicKey.toBase58()) || s.signers.includes(recorder.publicKey.toBase58())) rk.settlerWasNeverProgramKey = false;
      setIndex(sol, w0.iStart, f.now); // leave custody state tidy for the next iteration
      void yes;
    }
  });

  it("refuses: settle early, settle twice, wrong custody, wrong owner, backwards index", async () => {
    const { id, groupId, r } = await openWindow(); must(r, "open"); await addLegs(id, groupId);
    const w0 = f.window(id);
    const mk = (idx: PublicKey) => f.dem.settle({ settler: outsider.publicKey, windowId: id, groupId, indexAccount: idx });
    const rec = (name: string, rr: { ok: boolean; errName: string | null }, expectName: string) => {
      expect(rr.ok).toBe(false); expect(rr.errName).toBe(expectName);
      (results.refusals as any[]).push({ case: name, err: rr.errName });
    };
    rec("settle before expiry", f.send([mk(sol)], [outsider]), "NotExpired");
    f.warp(DURATION + 30);
    rec("wrong custody (USDC custody for a SOL window)", f.send([mk(usdcCustody)], [outsider]), "IndexMismatch");
    // custody owned by a non-Jupiter program (sabotage): same bytes, wrong owner
    const fake = Keypair.generate().publicKey;
    f.setAccountRaw(fake, PROGRAM_KEY.publicKey, f.custodyBytes(sol));
    const w = f.window(id);
    // window pinned to the real custody, so a lookalike is refused at the key check
    rec("lookalike custody under another owner", f.send([mk(fake)], [outsider]), "IndexMismatch");
    // backwards index
    setIndex(sol, w0.iStart - 1_000_000n, f.now);
    rec("index went backwards", f.send([mk(sol)], [outsider]), "IndexWentBackwards");
    // custody account re-owned (what a swapped-in account looks like to the program)
    const good = f.custodyBytes(sol);
    f.setAccountRaw(sol, PROGRAM_KEY.publicKey, good);
    rec("custody account not owned by Jupiter (DEM_SABOTAGE=index)", f.send([mk(sol)], [outsider]), "WrongOwner");
    f.setAccountRaw(sol, JUP, good);
    setIndex(sol, w0.iStart + 1_000_000n, f.now);
    must(f.send([mk(sol)], [outsider]), "settle ok");
    rec("settle twice", f.send([mk(sol)], [outsider]), "AlreadySettled");
    expect(w.settled).toBe(false); // snapshot taken before settle
  });

  it("refuses bad window parameters and unlisted custody", async () => {
    const rec = (name: string, rr: { ok: boolean; errName: string | null }, expectName: string) => {
      expect(rr.ok).toBe(false); expect(rr.errName).toBe(expectName); (results.refusals as any[]).push({ case: name, err: rr.errName });
    };
    rec("duration under 330 s", (await openWindow({ duration: 200 })).r, "BadDuration");
    rec("edges not ascending", (await openWindow({ edges: [2000, 1000] })).r, "BadEdges");
    rec("edges start at zero", (await openWindow({ edges: [0, 1000] })).r, "BadEdges");
    rec("custody not on allowlist", (await openWindow({ indexAccount: Keypair.generate().publicKey })).r, "CustodyNotAllowed");
    const notJup = Keypair.generate().publicKey;
    const bytes = f.custodyBytes(sol);
    // allowlisted key can't be forged: put a non-Jupiter-owned account at the allowlisted BTC custody address
    f.setAccountRaw(CUSTODIES.BTC, PROGRAM_KEY.publicKey, bytes);
    rec("allowlisted address, wrong owner", (await openWindow({ indexAccount: CUSTODIES.BTC })).r, "WrongOwner");
    void notJup;
  });

  it("refuses mirror updates in Jupiter mode, and pause blocks open_window but not settle", async () => {
    const snap: MirrorSnap = { cumulative: 1n, lastUpdate: 1n, owned: 1n, locked: 1n, minBps: 1n, maxBps: 2n, targetBps: 1n, targetUtil: 5n, sourceSlot: 1n, sourceSig: new Uint8Array(64) };
    const m = f.send([f.dem.mirrorUpdate(recorder.publicKey, CUSTODIES.SOL, snap)], [recorder]);
    expect(m.ok).toBe(false); expect(m.errName).toBe("MirrorDisabled");
    (results.refusals as any[]).push({ case: "mirror_update on a Jupiter-mode deployment", err: m.errName });

    const { id, groupId, r } = await openWindow(); must(r, "open"); await addLegs(id, groupId);
    must(f.send([f.dem.setPaused(admin.publicKey, true)], [admin]), "pause");
    const blocked = await openWindow();
    expect(blocked.r.ok).toBe(false); expect(blocked.r.errName).toBe("Paused");
    (results.refusals as any[]).push({ case: "open_window while paused", err: blocked.r.errName });
    const notAdmin = f.send([f.dem.setPaused(outsider.publicKey, false)], [outsider]);
    expect(notAdmin.ok).toBe(false);
    (results.refusals as any[]).push({ case: "set_paused by non-admin", err: notAdmin.errName });
    const w0 = f.window(id); f.warp(DURATION + 20); setIndex(sol, w0.iStart + 5_000_000n, f.now);
    must(f.send([f.dem.settle({ settler: outsider.publicKey, windowId: id, groupId, indexAccount: sol })], [outsider]), "settle while paused");
    (results.refusals as any[]).push({ case: "settle while paused", err: null, note: "allowed by design" });
    must(f.send([f.dem.setPaused(admin.publicKey, false)], [admin]), "unpause");
  });

  it("settles from the unmodified live custody bytes: R uses the real accrual, no mutation", async () => {
    const { id, groupId, r } = await openWindow({ duration: 3600 }); must(r, "open"); await addLegs(id, groupId);
    const w0 = f.window(id);
    f.warp(3600 + 15); // custody untouched: only Jupiter's pending accrual moves the index
    const live = custodyState(sol);
    const expectI = indexNow(live, BigInt(f.now))!;
    must(f.send([f.dem.settle({ settler: outsider.publicKey, windowId: id, groupId, indexAccount: sol })], [outsider]), "settle");
    const w = f.window(id);
    expect(w.iEnd).toBe(expectI);
    expect(w.realizedBps).toBe(realizedBps(w0.iStart, expectI, w0.startTs, BigInt(f.now))!);
    (results as any).liveBytesSettle = { iStart: w0.iStart.toString(), iEnd: w.iEnd.toString(), realizedBps: Number(w.realizedBps), band: w.winningLeg };
  });
});

describe("pm-AMM quote port against the real binary", () => {
  it("predicts tokens out for a buy within tolerance (rescaled reserves)", async () => {
    const { id, groupId, r } = await openWindow({ duration: 86400 }); must(r, "open"); await addLegs(id, groupId);
    const w = f.window(id); const market = w.legs[2];
    must(f.send([await f.pm.ix.depositLiquidity({ signer: lp.publicKey, market, amount: 100_000_000n })], [lp]), "deposit");
    f.warp(7200);
    const read = () => { const m = decodePmMarket(Buffer.from(f.svm.getAccount(market)!.data));
      return { lZero: m.lZero, reserveYes: m.reserveYes, reserveNo: m.reserveNo, lastAccrualTs: m.lastAccrualTs, endTs: m.endTs }; };
    const amounts = [5_000_000, 20_000_000, 60_000_000]; const rows: any[] = [];
    for (const amt of amounts) {
      const st = read(); const yes = pm.yesMint(market), no = pm.noMint(market);
      const q = quoteBuy(st, f.now, amt, "yes"); const qOld = quoteBuy(st, f.now, amt, "yes", false);
      const before = f.tokenBalance(trader.publicKey, yes);
      const swap = await f.pm.ix.swap({ signer: trader.publicKey, market, direction: "usdcToYes", amountIn: BigInt(amt), minOutput: 1n, creatorAuthority: authority });
      must(f.send([f.ataIx(trader.publicKey, yes, trader.publicKey), f.ataIx(trader.publicKey, no, trader.publicKey), swap], [trader]), "swap");
      const got = Number(f.tokenBalance(trader.publicKey, yes) - before);
      rows.push({ usdcIn: amt, actual: got, quote: Math.round(q.tokens), quoteNoRescale: Math.round(qOld.tokens), errBps: Math.round(((q.tokens - got) / got) * 10_000) });
    }
    (results as any).quoteCheck = rows;
    for (const r of rows) expect(Math.abs(r.errBps)).toBeLessThan(150); // within 1.5%
  });
});

afterAll(() => {
  mkdirSync(resolve(ROOT, "data"), { recursive: true });
  const so = require("node:fs").statSync(resolve(ROOT, "target/deploy-v0/demurrage.so")).size;
  (results as any).programBytes = so;
  writeFileSync(resolve(ROOT, "data/fork-results.json"), JSON.stringify(results, null, 2));
});
