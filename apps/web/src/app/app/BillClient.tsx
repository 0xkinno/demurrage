"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LineChart } from "@/components/LineChart";
import { Card, Icon, Notice, SectionLabel, Skeleton, Stat, pct, short, usd, useFetch, useQuery } from "@/components/ui";
import { useActor } from "@/lib/actor";
import { PublicKey } from "@solana/web3.js";

interface Pos {
  position: string; market: string; side: "long" | "short"; sizeUsd: number; collateralUsd: number; leverage: number; entry: number; mark: number; collateralCustody: string;
  borrowFeeUsd: { ours: number; jupiter: number; diff: number }; annualBps: number; hourlyBps: number; hourlyUsd: number; projected: { h24: number; d7: number };
  liquidation: { jupiter: number; estimate: number }; creep: { hour: number; liq: number; fee: number }[];
}
interface BillRes { address: string; count: number; positions: Pos[]; fetchedAt: number }

function PositionCard({ p }: { p: Pos }) {
  const series = useMemo(() => [
    { id: "liq", color: "#6B2EE6", width: 3 as const, kind: "line" as const, data: p.creep.map((c) => ({ t: c.hour, v: c.liq })) },
    { id: "entry", color: "#FF6A1F", dashed: true, data: p.creep.map((c) => ({ t: c.hour, v: p.mark })) },
  ], [p]);
  const drift = Math.abs(p.creep[p.creep.length - 1].liq - p.creep[0].liq);
  const match = Math.abs(p.borrowFeeUsd.diff) < 0.0001;
  return (
    <Card lift={false} solid className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <div className="flex flex-wrap items-center gap-2"><span className="pill !bg-ink !text-paper">{p.market} {p.side}</span><span className="pill num">{p.leverage.toFixed(1)}x</span><span className="pill mono text-[12px]">{short(p.position)}</span>
          <span className="pill">bills in {p.collateralCustody}</span></div>
        <div className="mt-6 grid grid-cols-2 gap-6">
          <Stat label="Size" value={usd(p.sizeUsd, 0)} sub={`collateral ${usd(p.collateralUsd, 2)}`} />
          <Stat label="Borrow fee paid" value={usd(p.borrowFeeUsd.ours, 4)} sub={<span className={match ? "text-green" : "text-emberink"}>{match ? "MATCH" : "differs"} Jupiter shows {usd(p.borrowFeeUsd.jupiter, 4)}</span>} accent />
          <Stat label="Rate now" value={`${(p.hourlyBps / 100).toFixed(4)}%`} sub={`per hour · ${pct(p.annualBps)} a year`} />
          <Stat label="Next 7 days" value={usd(p.projected.d7, 2)} sub={`${usd(p.projected.h24, 2)} in 24 h at today's rate`} />
        </div>
        <div className="mt-7 rounded-2xl bg-mist/70 p-4 text-[14px] leading-relaxed">
          <b>Liquidation price</b> is {p.liquidation.jupiter.toFixed(2)} on Jupiter. With the mark flat, borrow fees alone move it by about <span className="num font-bold">{drift.toFixed(4)}</span> over the week at today's rate, and faster if the rate climbs.
        </div>
        {p.collateralCustody === "USDC" || p.collateralCustody === "USDT" ? <p className="mt-4 text-[12.5px] leading-relaxed opacity-72">This position bills in {p.collateralCustody}. The fee already paid is exact. The forward projection uses the curve rate, and in our recordings the {p.collateralCustody} custody index has grown faster than that curve, so treat the projection as a floor.</p> : null}
        <div className="mt-6 flex flex-wrap gap-3"><Link href={`/windows?size=${Math.round(p.sizeUsd)}&rate=${Math.round(p.annualBps)}`} className="btn btn-primary">Cap this bill</Link><a className="btn btn-ghost" href={`https://explorer.solana.com/address/${p.position}`} target="_blank" rel="noreferrer">Position account</a></div>
      </div>
      <div>
        <div className="label">Liquidation price over 7 days, mark flat at {p.mark.toFixed(2)}</div>
        <div className="mt-3"><LineChart series={series} height={250} ariaLabel={`Liquidation price drifting over seven days for the ${p.market} ${p.side}`} /></div>
        <div className="mt-2 flex gap-5 text-[13px]"><span className="flex items-center gap-2"><i className="h-[3px] w-5 rounded bg-violet" />liquidation price</span><span className="flex items-center gap-2"><i className="h-0 w-5 border-t-2 border-dashed border-ember" />mark</span></div>
        <p className="mt-3 text-[12.5px] opacity-72">Own estimate: {p.liquidation.estimate.toFixed(2)} (500x maximum leverage assumed) versus Jupiter {p.liquidation.jupiter.toFixed(2)}. The borrow fee is exact, the liquidation price is an estimate.</p>
      </div>
    </Card>
  );
}

function Bill({ example }: { example: BillRes | null }) {
  const actor = useActor(); const q = useQuery();
  const [input, setInput] = useState(""); const [addr, setAddr] = useState("");
  useEffect(() => { const a = q.get("address"); if (a) { setInput(a); setAddr(a); } }, [q]);
  useEffect(() => { if (!addr && actor.publicKey && actor.kind === "wallet") { const a = actor.publicKey.toBase58(); setInput(a); setAddr(a); } }, [actor.publicKey, actor.kind, addr]);
  const valid = useMemo(() => { try { new PublicKey(input.trim()); return true; } catch { return false; } }, [input]);
  const { data, error, loading } = useFetch<BillRes>(addr ? `/api/bill?address=${encodeURIComponent(addr)}` : null, 30000);
  const shown: BillRes | null = data ?? (!addr ? example : null);
  const isExample = !addr && !!example;
  const submit = () => { if (!valid) return; setAddr(input.trim()); window.history.replaceState(null, "", `/app?address=${input.trim()}`); };
  return (
    <div className="mx-auto w-[min(1200px,calc(100%-24px))] pt-10">
      <SectionLabel n="01">Your bill</SectionLabel>
      <h1 className="display mt-4 text-[clamp(38px,5.4vw,68px)]">What is Jupiter charging you to hold?</h1>
      <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed opacity-75">Paste any Solana address. Read-only, mainnet, no wallet needed. Every number below is computed from the raw position account and the live custody index.</p>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-8 flex max-w-[780px] flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="addr">Solana address</label>
        <input id="addr" className="input" placeholder="Paste a wallet address" value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} autoComplete="off" aria-invalid={!!input && !valid} />
        <button className="btn btn-primary sm:min-w-[160px]" disabled={!valid} type="submit">Check my bill</button>
      </form>
      {input && !valid ? <p className="mt-2 text-[13px] text-[#C0262D]" role="alert">That is not a valid Solana address.</p> : null}
      <div className="mt-10 grid gap-6">
        {loading && addr && !data ? <Card lift={false}><Skeleton h={22} w={220} /><div className="mt-5 grid grid-cols-2 gap-6"><Skeleton h={60} /><Skeleton h={60} /><Skeleton h={60} /><Skeleton h={60} /></div></Card> : null}
        {error ? <Notice tone="error" title="Could not read positions">{error}. Check the address and try again.</Notice> : null}
        {shown && shown.count === 0 ? <Notice tone="info" title="No open Jupiter positions for this address">Positions on the SOL, ETH and BTC markets show up here. Paste an address that holds one to see the bill.</Notice> : null}
        {isExample ? <div className="flex flex-wrap items-center gap-3"><span className="pill !bg-mist"><span className="dot dot-ember" />Example: a public Jupiter position. Paste yours.</span><span className="pill mono text-[12px]">owner {short(example!.address)}</span></div> : null}
        {shown?.positions.map((p, i) => i === 0 ? <div key={p.position} data-tour="bill"><PositionCard p={p} /></div> : <PositionCard key={p.position} p={p} />)}
        {!addr && !example ? <Card lift={false}><div className="flex items-start gap-4"><Icon.bill size={28} /><div><div className="display text-[26px]">Nothing to show yet</div><p className="mt-2 max-w-[56ch] text-[15px] opacity-70">Connect a wallet, or paste an address. Any public address works, including a large trader you want to look at.</p></div></div></Card> : null}
      </div>
    </div>
  );
}
export default function BillClient({ example }: { example: BillRes | null }) { return <Bill example={example} />; }
