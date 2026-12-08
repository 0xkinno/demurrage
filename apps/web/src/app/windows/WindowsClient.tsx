"use client";
import Link from "next/link";
import { bandLabel, bandsFromEdges } from "@demurrage/core";
import { Card, Icon, Notice, SectionLabel, Skeleton, dur, fmtTime, pct, useFetch, useNow, useQuery } from "@/components/ui";
import { useNetwork } from "@/lib/actor";
import { BandBars, type Snap } from "@/components/WindowBits";
import { TryFree } from "@/components/TryFree";
import { REHEARSAL_LABEL, SHORT_WINDOW_LABEL, isShortWindow } from "@/lib/env";

function List({ initialSnap }: { initialSnap: Snap | null }) {
  const { cluster } = useNetwork(); const q = useQuery(); const now = useNow();
  const { data, error, loading } = useFetch<Snap>(cluster === "devnet" ? "/api/windows" : null, 15000, initialSnap);
  const size = q.get("size");
  return (
    <div className="mx-auto w-[min(1200px,calc(100%-24px))] pt-14">
      <SectionLabel n="02">Windows</SectionLabel>
      <h1 className="display mt-4 text-[clamp(38px,5.4vw,68px)]">Open windows, bands and depth.</h1>
      <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed opacity-75">Each window is one pm-AMM group market on a Jupiter borrow rate. Buy the bands above your ceiling to cap a bill. Write caps by depositing liquidity if you are on the other side.</p>
      {size ? <div className="mt-6"><Notice tone="info" title={`Capping a ${Number(size).toLocaleString()} USD position`}>Choose a window below. The ticket opens with your size filled in.</Notice></div> : null}
      {cluster === "mainnet" ? (
        <div className="mt-8"><Notice tone="warn" title="Switch to the devnet rehearsal to trade">Your bill and the live index come straight from Jupiter's accounts. Windows open and settle on the devnet rehearsal, and the fork receipts show the program settling against Jupiter's real account bytes. <Link className="link" href="/receipts">Open receipts</Link>.</Notice></div>
      ) : (
        <div className="mt-8 flex flex-wrap items-center gap-3"><TryFree initialSnap={initialSnap} /><span className="pill"><span className="dot dot-ember" />{REHEARSAL_LABEL}</span>{data?.mirror ? <span className="pill num text-[12.5px]">mirror slot {data.mirror.sourceSlot.toLocaleString()}</span> : null}</div>
      )}
      <div className="mt-8 grid gap-6 lg:grid-cols-2" data-tour="cap">
        {cluster === "devnet" && loading ? <><Card lift={false}><Skeleton h={160} /></Card><Card lift={false}><Skeleton h={160} /></Card></> : null}
        {cluster === "devnet" && error ? <Notice tone="error" title="Could not read windows">{error}</Notice> : null}
        {cluster === "devnet" && data && !data.deployed ? <div className="lg:col-span-2"><Notice tone="warn" title="The devnet program is not deployed yet">Windows appear here as soon as the program is live on devnet. The program already runs end to end on a mainnet fork. <Link className="link" href="/receipts">See the receipts</Link>.</Notice></div> : null}
        {data?.deployed && data.windows.length === 0 ? <div className="lg:col-span-2"><Notice tone="info" title="No windows opened yet">Anyone can open one: the program is permissionless.</Notice></div> : null}
        {data?.windows.map((w) => {
          const left = w.endTs - now; const bands = bandsFromEdges(w.edges);
          return (
            <Link key={w.id} href={`/window/${w.id}${size ? `?size=${size}` : ""}`} className="block">
              <Card className="h-full">
                <div className="flex items-start justify-between gap-3"><div><div className="label">Window {w.id} · {w.symbol} borrow rate</div><div className="display mt-1 text-[28px]">{w.settled ? `Settled at ${pct(w.realizedBps)}` : left > 0 ? `Closes in ${dur(left)}` : "Ready to settle"}</div></div>
                  <span className={`pill !font-bold ${w.settled ? "!bg-green !text-white" : left > 0 ? "" : "!bg-ember !text-ink"}`}>{w.settled ? "settled" : left > 0 ? "open" : "settle now"}</span></div>
                <div className="mt-4 grid gap-1.5">{bands.map((b) => <div key={b.index} className="flex items-center gap-3 text-[13.5px]"><span className="label w-7">B{b.index}</span><span className="flex-1 truncate num">{bandLabel(b)}</span><span className="num font-bold">{((w.settled ? (w.winningLeg === b.index ? 1 : 0) : (w.legs[b.index]?.priceYes ?? 0)) * 100).toFixed(0)}%</span></div>)}</div>
                <div className="mt-4 text-[12.5px] opacity-72 num">{fmtTime(w.startTs)} to {fmtTime(w.endTs)}</div>{isShortWindow(w) ? <div className="mt-1 text-[12.5px] opacity-72">{SHORT_WINDOW_LABEL}</div> : null}
              </Card>
            </Link>
          );
        })}
      </div>
      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        <Card><div className="flex items-center gap-3"><Icon.anchor /><div className="display text-[26px]">Write caps (for JLP holders)</div></div><p className="mt-3 text-[15px] leading-relaxed opacity-75">You already earn a share of borrow fees through JLP, which Jupiter's docs put at 75% of fees on the SOL, ETH and BTC markets. Deposit mUSDC into a window's legs with pm-AMM <span className="mono">deposit_liquidity</span> from your own wallet, and collect the premium when the rate stays under the ceiling. Open a window to find the Write caps panel.</p></Card>
        <Card><div className="flex items-center gap-3"><Icon.hourglass /><div className="display text-[26px]">Open a window</div></div><p className="mt-3 text-[15px] leading-relaxed opacity-75">Opening is permissionless: <span className="mono">open_window</span> then <span className="mono">add_leg</span> per band. The opener pays pm-AMM rent from the program's authority account, about 0.166 SOL for four bands in our fork measurement. Use the command line script <span className="mono">scripts/open-window.ts</span> in the repository.</p></Card>
      </div>
    </div>
  );
}
export default function WindowsClient({ initialSnap }: { initialSnap: Snap | null }) { return <List initialSnap={initialSnap} />; }
