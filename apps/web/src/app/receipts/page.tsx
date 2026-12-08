"use client";
import Link from "next/link";
import { useMemo } from "react";
import { bandOf, realizedBps } from "@demurrage/core";
import { Card, Notice, SectionLabel, Skeleton, fmtTime, pct, short, useFetch } from "@/components/ui";
import { Recompute, type Snap } from "@/components/WindowBits";

interface Facts { fork: { sweep: { band: number; targetBps: number; realizedBps: number; settleCu: number; window: number; iStart: string; iEnd: string; tStart: number; tSettle: number; edges: number[]; lagSeconds: number; claimedBaseUnits: string; yesTokensBought: string }[]; liveBytesSettle: { iStart: string; iEnd: string; realizedBps: number; band: number }; programs: Record<string, string> } }

function ForkRow({ r }: { r: Facts["fork"]["sweep"][number] }) {
  const calc = useMemo(() => { const x = realizedBps(BigInt(r.iStart), BigInt(r.iEnd), BigInt(r.tStart), BigInt(r.tSettle)); return { r: x === null ? null : Number(x), band: x === null ? -1 : bandOf(x, r.edges) }; }, [r]);
  const ok = calc.r === r.realizedBps && calc.band === r.band;
  return (
    <tr className="border-t hair">
      <td className="py-3 num">{r.window}</td><td className="num">{r.iStart.slice(0, 10)}…</td><td className="num">{r.iEnd.slice(0, 10)}…</td>
      <td className="num">{pct(r.realizedBps)}</td><td className="num font-bold">B{r.band}</td><td className="num">{r.lagSeconds}s</td><td className="num">{r.settleCu.toLocaleString()}</td>
      <td className="text-right"><span className={`pill !h-7 !font-bold ${ok ? "!bg-green !text-white" : "!bg-[#C0262D] !text-white"}`}>{ok ? "MATCH" : "MISMATCH"}</span></td>
    </tr>
  );
}

export default function Receipts() {
  const win = useFetch<Snap>("/api/windows", 20000);
  const facts = useFetch<Facts>("/data/facts.json");
  const settled = win.data?.windows.filter((w) => w.settled) ?? [];
  return (
    <div className="mx-auto w-[min(1200px,calc(100%-24px))] pt-14">
      <SectionLabel n="05">Receipts</SectionLabel>
      <h1 className="display mt-4 text-[clamp(38px,5.4vw,68px)]">Every settlement, recomputed by you.</h1>
      <p className="mt-4 max-w-[64ch] text-[17px] leading-relaxed opacity-75">Start index, end index, realized rate, winning band. The Recompute badge runs the same integer math in your browser and checks it against what the program stored and what the pm-AMM group says.</p>

      <h2 className="display mt-14 text-[32px]">Devnet rehearsal windows</h2>
      <div className="mt-5 grid gap-6">
        {win.loading ? <Card lift={false}><Skeleton h={120} /></Card> : null}
        {win.data && !win.data.deployed ? <Notice tone="warn" title="The devnet program is not deployed yet">Rehearsal receipts appear here once windows settle. The mainnet fork receipts below are already real.</Notice> : null}
        {win.data?.deployed && settled.length === 0 ? <Notice tone="info" title="No window has settled yet">Open a window and wait for it to expire. <Link href="/windows" className="link">Windows</Link></Notice> : null}
        {settled.map((w) => (
          <div key={w.id} className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
            <Card lift={false} solid><div className="label">Window {w.id}</div><div className="display mt-1 text-[30px]">Band {w.winningLeg} at {pct(w.realizedBps)}</div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-[13.5px]"><div><dt className="label">I_start</dt><dd className="mono num break-all">{w.iStart}</dd></div><div><dt className="label">I_end</dt><dd className="mono num break-all">{w.iEnd}</dd></div><div><dt className="label">Window</dt><dd className="num">{fmtTime(w.startTs)}</dd></div><div><dt className="label">Settled</dt><dd className="num">{fmtTime(w.tSettle)}</dd></div></dl>
              <Link href={`/window/${w.id}`} className="btn btn-ghost btn-sm mt-4">Open window</Link></Card>
            <Recompute w={w} />
          </div>
        ))}
      </div>

      <h2 className="display mt-16 text-[32px]">Fork receipts, real Jupiter and pm-AMM bytes</h2>
      <p className="mt-3 max-w-[70ch] text-[15.5px] leading-relaxed opacity-75">The deployed program binary run against the real pm-AMM and Metaplex binaries dumped from mainnet and Jupiter's real SOL custody account bytes, in JupiterCustody mode. The custody index is then advanced to land the realized rate in each band, and anyone settles. Reality rung: <b>program on devnet, and on a fork against real Jupiter and pm-AMM bytes.</b></p>
      <Card lift={false} solid className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[720px] text-[14px]"><thead><tr className="label text-left"><th className="pb-3 font-medium">Window</th><th className="font-medium">I_start</th><th className="font-medium">I_end</th><th className="font-medium">Realized</th><th className="font-medium">Band</th><th className="font-medium">Lag</th><th className="font-medium">Settle CU</th><th className="text-right font-medium">Recompute</th></tr></thead>
          <tbody>{facts.data ? facts.data.fork.sweep.map((r) => <ForkRow key={r.window} r={r} />) : <tr><td colSpan={8}><Skeleton h={80} /></td></tr>}</tbody></table>
      </Card>
      {facts.data?.fork.liveBytesSettle ? <p className="mt-4 text-[13.5px] opacity-70">Untouched live bytes: with Jupiter's account unmodified, a one-hour window settled at {pct(facts.data.fork.liveBytesSettle.realizedBps)} a year, which is Jupiter's own curve rate for its utilization on the day we captured it (band {facts.data.fork.liveBytesSettle.band}).</p> : null}

      <h2 className="display mt-16 text-[32px]">Mainnet receipt</h2>
      <div className="mt-5"><Notice tone="info" title="Optional, needs the owner's approval">A single plain pm-AMM market on mainnet, seeded with 0.5 USDC and settled by a key with the same math, labelled &ldquo;mainnet receipt, settled by key, same math&rdquo;. It has not been created, so nothing is shown here. We do not display a placeholder as if it were real.</Notice></div>
    </div>
  );
}
