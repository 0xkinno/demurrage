"use client";
import { bandsFromEdges, bandLabel, bandOf, realizedBps, type Band } from "@demurrage/core";
import type { WindowView } from "@/lib/chain";
import { Icon, fmtTime, pct, short } from "./ui";

export interface Snap { ok: boolean; deployed: boolean; mode: number | null; paused: boolean; windowCount: number; windows: WindowView[]; mirror: { custody: string; sourceSlot: number; sourceSig: string; recordedAt: number; lastUpdate: number } | null; fetchedAt: number }

export function BandBars({ w, highlight }: { w: WindowView; highlight?: number | null }) {
  const bands: Band[] = bandsFromEdges(w.edges);
  return (
    <ul className="grid gap-2" aria-label="Band prices">
      {bands.map((b) => {
        const won = w.settled && w.winningLeg === b.index; const price = w.settled ? (won ? 1 : 0) : (w.legs[b.index]?.priceYes ?? 0); const hl = highlight === b.index;
        return (
          <li key={b.index} className={`rounded-2xl border px-4 py-3 ${won ? "border-green/50 bg-green/10" : hl ? "border-violet/40 bg-violet/5" : "hair bg-white/70"}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3"><span className="label w-8">B{b.index}</span><span className="num text-[15px] font-medium">{bandLabel(b)} a year</span></div>
              <div className="flex items-center gap-2"><span className="num text-[15px] font-bold">{(price * 100).toFixed(1)}%</span>{won ? <span className="pill !h-6 !bg-green !text-white">won</span> : hl ? <span className="pill !h-6">if settled now</span> : null}</div>
            </div>
            <div className="track mt-2.5"><div className="h-full rounded-full bg-violet" style={{ width: `${Math.max(2, Math.min(100, price * 100))}%`, transition: "width 400ms ease" }} /></div>
          </li>
        );
      })}
    </ul>
  );
}

export function RuleCard({ w, cluster = "devnet" }: { w: WindowView; cluster?: string }) {
  const bands = bandsFromEdges(w.edges);
  return (
    <div className="rule-card">
      <div className="label flex items-center gap-2"><Icon.settle size={16} />Rule card · the whole settlement</div>
      <p className="mt-3 text-[15px] leading-relaxed text-paper/85">Anyone can settle after <b>{fmtTime(w.endTs)}</b>. The program reads one account twice and divides:</p>
      <pre className="mt-3 overflow-x-auto rounded-xl bg-white/5 p-4"><code>{`R = (I_end − I_start) × 10,000 × 31,536,000
    ÷ (1e9 × (t_settle − t_start))        annual bps, rounded down

I_start = ${w.iStart}
t_start = ${w.startTs}  (${fmtTime(w.startTs)})`}</code></pre>
      <div className="mt-4 grid gap-1.5">
        {bands.map((b) => <div key={b.index} className="flex justify-between gap-3 text-[14px]"><span className="mono text-paper/60">band {b.index}</span><span className="mono">[{b.lo}, {b.hi === null ? "∞" : b.hi}) bps</span></div>)}
      </div>
      <p className="mt-4 text-[13.5px] leading-relaxed text-paper/70">Bands are half-open: a rate exactly on an edge belongs to the higher band. The account read is <a className="link !text-[#ffd9c4]" href={`https://explorer.solana.com/address/${w.indexAccount}${cluster === "devnet" ? "?cluster=devnet" : ""}`} target="_blank" rel="noreferrer"><span className="mono">{short(w.indexAccount, 6)}</span></a>{cluster === "devnet" ? " (index mirror, copied from Jupiter's SOL custody 7xS2…wdz by the recorder)" : " (Jupiter custody)"}. The program refuses if it is the wrong account, has the wrong owner, or the index went backwards.</p>
    </div>
  );
}

export function Recompute({ w }: { w: WindowView }) {
  if (!w.settled) return null;
  const r = realizedBps(BigInt(w.iStart), BigInt(w.iEnd), BigInt(w.startTs), BigInt(w.tSettle));
  const band = r === null ? -1 : bandOf(r, w.edges);
  const rOk = r !== null && Number(r) === w.realizedBps; const bOk = band === w.winningLeg; const gOk = w.groupResolved && w.groupWinningLeg === w.winningLeg;
  const all = rOk && bOk && gOk;
  const rows: [string, string, boolean][] = [
    ["Realized rate from the stored indices", `${r === null ? "n/a" : Number(r)} bps vs ${w.realizedBps} bps stored`, rOk],
    ["Band from the half-open edges", `band ${band} vs band ${w.winningLeg} stored`, bOk],
    ["pm-AMM group agrees", w.groupResolved ? `group winning leg ${w.groupWinningLeg}` : "group not resolved", gOk],
  ];
  return (
    <div data-tour="recompute" className={`card card-solid ${all ? "!border-green/50" : "!border-[#C0262D]/50"}`} aria-live="polite">
      <div className="flex items-center justify-between gap-3"><div className="label flex items-center gap-2"><Icon.recompute size={16} />Recompute in your browser</div><span className={`pill !font-bold ${all ? "!bg-green !text-white" : "!bg-[#C0262D] !text-white"}`}>{all ? "MATCH" : "MISMATCH"}</span></div>
      <ul className="mt-4 grid gap-2.5 text-[14.5px]">{rows.map(([t, d, ok]) => <li key={t} className="flex items-start justify-between gap-4 border-b hair pb-2.5"><span>{t}<span className="mt-0.5 block text-[12.5px] opacity-72 num">{d}</span></span><span className={ok ? "font-bold text-green" : "font-bold text-[#C0262D]"}>{ok ? "match" : "mismatch"}</span></li>)}</ul>
      <p className="mt-3 text-[12.5px] leading-relaxed opacity-72">I_start {w.iStart} · I_end {w.iEnd} · window {fmtTime(w.startTs)} to {fmtTime(w.tSettle)} · settle lag {w.tSettle - w.endTs} s.</p>
    </div>
  );
}

export const rateOf = (bps: number) => pct(bps);
