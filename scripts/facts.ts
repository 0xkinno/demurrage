/**
 * Generates docs/FACTS.json. Every headline number in the README, the UI and the submission comes from here.
 * Inputs: data/fork-results.json (fork suite), data/golden_probe.json (live positions vs Jupiter), data/sol_custody_readings.jsonl (index recorder),
 * and, when the devnet program is deployed, the chain itself (windows, settlements, recompute, resolver keys).
 */
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync, copyFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { resolve } from "node:path";
import { Connection, PublicKey } from "@solana/web3.js";
import { bandOf, realizedBps } from "@demurrage/core";
import { DemurrageClient, decodeConfig, decodeWindow, decodePmGroup } from "@demurrage/client";
import { traction } from "./traction.js";

const ROOT = resolve(import.meta.dirname, "..");
const rd = <T>(p: string): T | null => (existsSync(resolve(ROOT, p)) ? JSON.parse(readFileSync(resolve(ROOT, p), "utf8")) : null);
const lines = (p: string) => (existsSync(resolve(ROOT, p)) ? readFileSync(resolve(ROOT, p), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const sh = (c: string) => execSync(c, { cwd: ROOT, encoding: "utf8" }).trim();

const fork = rd<any>("data/fork-results.json");
const golden = rd<[string, number, number, number][]>("data/golden_probe.json");
const readings = lines("data/sol_custody_readings.jsonl").filter((s) => !s.err);

const facts: Record<string, unknown> = { generatedAt: new Date().toISOString(), generator: "scripts/facts.ts" };
facts.build = { firstCommit: sh("git log --reverse --format=%cI | head -1"), commits: Number(sh("git rev-list --count HEAD")), authors: sh("git log --format=%an | sort -u").split("\n") };

const v3 = resolve(ROOT, "target/deploy/demurrage.so"), v0 = resolve(ROOT, "target/deploy-v0/demurrage.so");
const programId = process.env.DEMURRAGE_PROGRAM_ID ?? process.env.NEXT_PUBLIC_DEMURRAGE_PROGRAM_ID ?? "Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC";
const RENT_PER_BYTE = 6960; // lamports per byte (3480 per byte-year x 2 years exemption)
const programBytes = existsSync(v3) ? statSync(v3).size : null;
facts.program = {
  id: programId, bytesSbfV3: programBytes, bytesSbfV0: existsSync(v0) ? statSync(v0).size : null,
  rentExemptLamportsApprox: programBytes ? (programBytes + 45 + 128) * RENT_PER_BYTE + (36 + 128) * RENT_PER_BYTE : null,
  rentPerFourBandWindowLamports: fork?.rentPerWindowLamports ? Number(fork.rentPerWindowLamports) : null,
};

if (fork) {
  facts.fork = {
    cluster: fork.cluster, programs: fork.programs, computeUnits: fork.cu, txBytes: fork.tx, sweep: fork.sweep, refusals: fork.refusals, quoteCheck: fork.quoteCheck,
    liveBytesSettle: fork.liveBytesSettle, resolver: fork.resolver,
    settlements: fork.sweep.length + 1, bandsCovered: new Set(fork.sweep.map((s: any) => s.band)).size,
    maxQuoteErrorBps: Math.max(...fork.quoteCheck.map((q: any) => Math.abs(q.errBps))),
  };
  facts.resolver_keys_fork = fork.resolver.authorityIsOnCurve ? "unknown" : fork.resolver.settlesSignedByAuthority;
}
if (golden?.length) {
  const diffs = golden.map(([, size, ours, theirs]) => ({ size, ours, theirs, diffMicroUsd: ours - theirs }));
  facts.golden = { positions: golden.length, maxAbsDiffMicroUsd: Math.max(...diffs.map((d) => Math.abs(d.diffMicroUsd))), maxDiffUsdOfSize: Math.max(...diffs.map((d) => Math.abs(d.diffMicroUsd) / 1e6 / d.size)), rows: diffs, source: "Jupiter perps API borrowFees vs size x (index_now - snapshot) / 1e9" };
}
if (readings.length > 2) {
  const upd = readings.filter((s, i) => i === 0 || s.last_update !== readings[i - 1].last_update).map((s) => s.last_update);
  const gaps = upd.slice(1).map((v, i) => v - upd[i]).sort((a, b) => a - b);
  facts.indexRecorder = { custody: "SOL", readings: readings.length, updatesObserved: upd.length, gapSeconds: { min: gaps[0], median: gaps[Math.floor(gaps.length / 2)], max: gaps[gaps.length - 1] } };
}

// ---- chain: devnet program, derived counters (never typed by hand)
const rpc = process.env.RPC_DEVNET ?? "https://api.devnet.solana.com";
try {
  const c = new Connection(rpc, "confirmed"); const dem = new DemurrageClient(new PublicKey(programId));
  const prog = await c.getAccountInfo(new PublicKey(programId));
  if (!prog?.executable) { facts.devnet = { deployed: false }; }
  else {
    const cfg = decodeConfig((await c.getAccountInfo(dem.pdas.config()))!.data); const n = Number(cfg.windowCount);
    let settled = 0, match = 0; const nonPdaAuthorities = new Set<string>(); const signersOfSettle = new Set<string>();
    for (let i = 0; i < n; i++) {
      const a = await c.getAccountInfo(dem.pdas.window(i)); if (!a) continue; const w = decodeWindow(a.data);
      const g = await c.getAccountInfo(w.group); const grp = g ? decodePmGroup(g.data) : null;
      if (grp && !grp.authority.equals(dem.pdas.authority())) nonPdaAuthorities.add(grp.authority.toBase58());
      if (w.settled) {
        settled++; const r = realizedBps(w.iStart, w.iEnd, w.startTs, w.tSettle);
        if (r !== null && r === w.realizedBps && bandOf(r, w.edges) === w.winningLeg && grp?.resolved && grp.winningLeg === w.winningLeg) match++;
      }
    }
    try { facts.traction = await traction(c, new PublicKey(programId)); } catch (e) { facts.traction = { error: String((e as Error).message) }; }
    facts.devnet = { deployed: true, windows: n, settlements_total: settled, settlements_recomputed_match: match, resolver_keys: nonPdaAuthorities.size, authorityPda: dem.pdas.authority().toBase58(), settleSigners: [...signersOfSettle] };
  }
} catch (e) { facts.devnet = { deployed: "unknown", error: String((e as Error).message) }; }


// ---- the cap that paid: short rehearsal windows from data/devnet-rehearsal.json
const reh = rd<{ windows: any[] }>("data/devnet-rehearsal.json");
const tight = (reh?.windows ?? []).filter((w) => w.tight && w.settled);
if (tight.length) {
  const rows = tight.map((w) => ({ id: w.id, custody: w.custody, edges: w.edges, realizedBps: Number(w.settled.realizedBps), winningLeg: w.settled.winningLeg, claimedMusdc: Number(w.claimedBaseUnits ?? 0) / 1e6, settleSig: w.sigs.settle as string, claimSig: String(w.sigs.claim ?? "") }));
  facts.paidReceipt = { windows: (reh?.windows ?? []).filter((w) => w.tight).length, settled: rows.length, paidAboveBand0: rows.filter((r) => r.winningLeg >= 1 && r.claimedMusdc > 0).length, totalClaimedMusdc: Number(rows.reduce((a, r) => a + r.claimedMusdc, 0).toFixed(6)), rows };
}

// ---- mainnet receipt
const mr = rd<any>("data/mainnet-receipt.json");
if (mr?.receipt) facts.mainnetReceipt = { market: mr.receipt.market, name: mr.receipt.name, thresholdBps: mr.receipt.thresholdBps, openIndex: mr.receipt.openIndex, settled: !!mr.settlement, realizedBps: mr.settlement?.realizedBps ?? null, band: mr.settlement?.band ?? null, side: mr.settlement?.side ?? null, endIndex: mr.settlement?.endIndex ?? null, match: mr.recompute?.match ?? null, claimedUnits: mr.claimedUnits ?? null, spentLamports: mr.spentLamports ?? null, sigs: mr.sigs ?? {}, label: mr.receipt.label };

mkdirSync(resolve(ROOT, "docs"), { recursive: true });
writeFileSync(resolve(ROOT, "docs/FACTS.json"), JSON.stringify(facts, null, 2) + "\n");
mkdirSync(resolve(ROOT, "apps/web/public/data"), { recursive: true });
copyFileSync(resolve(ROOT, "docs/FACTS.json"), resolve(ROOT, "apps/web/public/data/facts.json"));
console.log("wrote docs/FACTS.json");
