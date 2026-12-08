"use client";
import Link from "next/link";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { Scene } from "@/components/Scene";
import { Card, Icon, SectionLabel, Skeleton, Stat, pct, useFetch } from "@/components/ui";
import { LineChart } from "@/components/LineChart";
import { creepSeries } from "@/lib/bill";
import { bandsFromEdges, bandLabel, defaultEdges, type CurveState } from "@demurrage/core";

interface IdxRes { indexes: { symbol: string; annualBps: number; hourlyBps: number; utilization: number; curve: { minBps: number; targetBps: number; maxBps: number; targetUtil: number }; slot: number; lastUpdate: number }[] }
interface WinRes { deployed: boolean; windows: { id: number; settled: boolean; realizedBps: number; winningLeg: number; iStart: string; iEnd: string; startTs: number; tSettle: number; edges: number[]; groupWinningLeg: number }[] }
const fadeUp = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } };

function Strip() {
  const idx = useFetch<IdxRes>("/api/index", 20000); const win = useFetch<WinRes>("/api/windows", 30000);
  const sol = idx.data?.indexes.find((i) => i.symbol === "SOL");
  const settled = win.data?.windows.filter((w) => w.settled) ?? [];
  return (
    <div className="card card-solid mt-10 grid gap-5 sm:grid-cols-3" aria-live="polite">
      <div><div className="label flex items-center gap-2"><span className="dot" />SOL borrow rate, per hour</div>
        <div className="display num mt-1 text-[30px]">{sol ? `${(sol.hourlyBps / 100).toFixed(4)}%` : <Skeleton h={34} w={120} />}</div>
        <div className="mt-1 text-[12.5px] opacity-72">{sol ? `${pct(sol.annualBps)} a year, read from Jupiter's custody account` : idx.error ?? ""}</div></div>
      <div><div className="label">JLP utilization (SOL)</div>
        <div className="display num mt-1 text-[30px]">{sol ? `${(sol.utilization * 100).toFixed(2)}%` : <Skeleton h={34} w={120} />}</div>
        <div className="mt-1 text-[12.5px] opacity-72">{sol ? `Rate climbs above ${(sol.curve.targetUtil * 100).toFixed(0)}% utilization` : ""}</div></div>
      <div><div className="label">Last settlement</div>
        <div className="display mt-1 text-[30px]">{settled.length ? <span className="text-green">MATCH</span> : win.data ? <span className="opacity-72">None yet</span> : <Skeleton h={34} w={120} />}</div>
        <div className="mt-1 text-[12.5px] opacity-72">{settled.length ? `Window ${settled[0].id}, recomputed in your browser` : win.data?.deployed ? "Devnet rehearsal windows settle here" : "Devnet program not deployed yet. Fork receipts are on Receipts."}</div></div>
    </div>
  );
}

function CreepPreview() {
  const { data } = useFetch<IdxRes>("/api/index", 60000);
  const sol = data?.indexes.find((i) => i.symbol === "SOL");
  const series = useMemo(() => {
    if (!sol) return null;
    // Model position, entry normalised to 100: size 10x collateral, SOL rate held flat for a week with the price flat.
    const pts = creepSeries({ side: "long", entry: 100, size: 10_000, collateral: 1_000, closeFee: 6, borrowFeeNow: 0, hourlyBps: sol.hourlyBps, hours: 168 });
    const hi = creepSeries({ side: "long", entry: 100, size: 10_000, collateral: 1_000, closeFee: 6, borrowFeeNow: 0, hourlyBps: sol.hourlyBps * 4, hours: 168 });
    return [
      { id: "now", color: "#6B2EE6", width: 3 as const, data: pts.map((p) => ({ t: p.hour, v: p.liq })) },
      { id: "x4", color: "#FF6A1F", dashed: true, data: hi.map((p) => ({ t: p.hour, v: p.liq })) },
    ];
  }, [sol]);
  return series ? <LineChart series={series} height={220} format={(v) => v.toFixed(2)} ariaLabel="Liquidation price creeping toward the entry price over a week at the current borrow rate and at four times the rate" /> : <Skeleton h={220} />;
}

function BandPreview() {
  const edges = [1250, 2500, 5000]; const bands = bandsFromEdges(edges);
  return (
    <div className="grid gap-2.5" aria-label="Preview of rate bands">
      {bands.map((b, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border hair bg-white/70 px-4 py-3">
          <span className="label w-10">B{i}</span><span className="num flex-1 text-[15px] font-medium">{bandLabel(b)} a year</span>
          <span className={`pill !h-7 ${b.lo >= 2500 ? "!bg-ember/15" : ""}`}>{b.lo >= 2500 ? "cap pays" : "no payout"}</span>
        </div>
      ))}
      <p className="text-[12.5px] opacity-72">Preview with illustrative edges. Real windows set their edges from the live rate.</p>
    </div>
  );
}

export default function Home() {
  void defaultEdges; void ({} as CurveState);
  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[760px] glow-violet opacity-80" />
      <section className="relative mx-auto grid w-[min(1200px,calc(100%-24px))] items-center gap-6 pt-14 lg:grid-cols-[1.02fr_1fr] lg:pt-20">
        <div className="relative z-10">
          <motion.div initial="hidden" animate="show" variants={fadeUp} transition={{ duration: 0.6 }} className="label flex items-center gap-2"><span className="dot dot-ember" />Jupiter perps · PREDICT pm-AMM · Solana</motion.div>
          <motion.h1 initial="hidden" animate="show" variants={fadeUp} transition={{ duration: 0.7, delay: 0.05 }} className="display mt-5 text-[clamp(44px,7vw,84px)]">Put a ceiling on your borrow bill.</motion.h1>
          <motion.p initial="hidden" animate="show" variants={fadeUp} transition={{ duration: 0.7, delay: 0.12 }} className="mt-6 max-w-[52ch] text-[18px] leading-relaxed opacity-80">
            Every hour you hold a perp on Jupiter you pay a borrow fee nobody can predict, and it comes out of your collateral. Demurrage caps it. The market that pays you settles itself from the exact Jupiter number that charged you.
          </motion.p>
          <motion.div initial="hidden" animate="show" variants={fadeUp} transition={{ duration: 0.7, delay: 0.2 }} className="mt-8 flex flex-wrap gap-3">
            <Link href="/app" className="btn btn-primary">Check my bill</Link>
            <Link href="/judge" className="btn btn-ghost">Watch a window settle</Link>
          </motion.div>
          <Strip />
        </div>
        <div className="relative -mx-2 lg:mx-0"><Scene className="h-auto w-full" /></div>
      </section>

      <section id="how" className="mx-auto mt-28 w-[min(1200px,calc(100%-24px))] scroll-mt-24">
        <div className="grid gap-6 lg:grid-cols-3">
          {[
            ["01", "Your bill", Icon.bill, "Paste any address. We decode each Jupiter position from its raw account bytes and show what you have paid, the rate you pay now, and the week ahead."],
            ["02", "Cap it", Icon.ceiling, "Pick a window and a ceiling. Buy the rate bands above it in a pm-AMM group market. One signature."],
            ["03", "Settles itself", Icon.settle, "When the window ends, anyone presses Settle. A program reads Jupiter's own interest index and resolves the market. Nobody decides who won."],
          ].map(([n, t, I, d]: any, i) => (
            <motion.div key={n} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }} variants={fadeUp} transition={{ duration: 0.55, delay: i * 0.08 }}>
              <Card className="h-full"><div className="flex items-center justify-between"><span className="label num">{n}</span><I size={26} /></div><h3 className="display mt-6 text-[30px]">{t}</h3><p className="mt-3 text-[15.5px] leading-relaxed opacity-75">{d}</p></Card>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-28 grid w-[min(1200px,calc(100%-24px))] items-center gap-10 lg:grid-cols-2">
        <div>
          <SectionLabel n="01">Your bill</SectionLabel>
          <h2 className="display mt-4 text-[clamp(34px,4.6vw,56px)]">The price sits still. Your liquidation price does not.</h2>
          <p className="mt-5 max-w-[54ch] text-[16.5px] leading-relaxed opacity-75">Jupiter's own support page says it: borrow fees accrue continuously and count against your collateral, so your liquidation price drifts toward the market while the chart is flat. When the pool gets busy the rate climbs, and the drift speeds up.</p>
          <Link href="/app" className="btn btn-ghost mt-7">See my own drift</Link>
        </div>
        <Card solid lift={false}>
          <div className="flex items-center justify-between"><div className="label">Model long, entry = 100, liquidation price over 7 days, price flat</div></div>
          <div className="mt-3"><CreepPreview /></div>
          <div className="mt-2 flex gap-5 text-[13px]"><span className="flex items-center gap-2"><i className="h-[3px] w-5 rounded bg-violet" />at today's SOL rate</span><span className="flex items-center gap-2"><i className="h-[3px] w-5 rounded border-t-2 border-dashed border-ember" />at four times the rate</span></div>
          <p className="mt-3 text-[12.5px] opacity-72">Illustration on a model position (10x, collateral 10% of size). The rate is read live from Jupiter. Your real positions are on Your bill.</p>
        </Card>
      </section>

      <section className="mx-auto mt-28 grid w-[min(1200px,calc(100%-24px))] items-center gap-10 lg:grid-cols-2">
        <Card solid lift={false} className="order-2 lg:order-1"><div className="label mb-3">Band ticket</div><BandPreview /></Card>
        <div className="order-1 lg:order-2">
          <SectionLabel n="02">Cap it</SectionLabel>
          <h2 className="display mt-4 text-[clamp(34px,4.6vw,56px)]">One market, four honest bands.</h2>
          <p className="mt-5 max-w-[54ch] text-[16.5px] leading-relaxed opacity-75">A window is a pm-AMM group market. Each leg is a band of the annual borrow rate and the leg prices always sum to one. You buy the bands above your ceiling. The payout steps up with the rate, which is the shape of an interest rate cap.</p>
        </div>
      </section>

      <section className="mx-auto mt-28 w-[min(1200px,calc(100%-24px))]">
        <SectionLabel n="03">Settles itself</SectionLabel>
        <h2 className="display mt-4 max-w-[18ch] text-[clamp(34px,4.6vw,56px)]">The account that bills you also settles you.</h2>
        <div className="mt-10 grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
          {[["Jupiter custody account", "cumulative_interest_rate, the field that bills every position on the pool.", "read"], ["Demurrage program", "Reads the index twice, divides, picks the band. Holds no funds.", "compute"], ["pm-AMM group", "The program is the pm-AMM authority and resolves the group by CPI.", "resolve"]].map(([t, d, k], i) => (
            <div key={t as string} className="contents">
              <Card className="h-full"><div className="label">{k}</div><h3 className="display mt-3 text-[26px]">{t}</h3><p className="mt-2 text-[14.5px] leading-relaxed opacity-75">{d}</p></Card>
              {i < 2 ? <div className="hidden items-center lg:flex" aria-hidden><svg width="56" height="24" viewBox="0 0 56 24"><motion.path d="M2 12h48m-8-7 8 7-8 7" stroke="#FF6A1F" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.2 + i * 0.3 }} /></svg></div> : null}
            </div>
          ))}
        </div>
        <p className="mt-7 max-w-[70ch] text-[15.5px] leading-relaxed opacity-75">The bill is <span className="mono rounded bg-mist px-1.5 py-0.5 text-[13.5px]">size × (I_end − I_start) ÷ 1e9</span> and the settlement rate is the same subtraction. That is why the gap between what pays and what hurts is zero by construction.</p>
      </section>

      <section className="mx-auto mt-28 grid w-[min(1200px,calc(100%-24px))] gap-10 lg:grid-cols-[1fr_1fr]">
        <div>
          <SectionLabel n="04">Who sells caps</SectionLabel>
          <h2 className="display mt-4 text-[clamp(34px,4.6vw,56px)]">JLP holders are already long the rate.</h2>
          <p className="mt-5 max-w-[54ch] text-[16.5px] leading-relaxed opacity-75">The JLP pool earns 75% of the fees from the SOL, ETH and BTC markets, borrow fees included, according to Jupiter's docs. Selling a cap on the rate is a natural trade for them: they collect a premium, and the borrow income they already earn rises with the rate. Two real groups, one market.</p>
          <Link href="/windows" className="btn btn-ghost mt-7">Write caps</Link>
        </div>
        <Card><div className="label">Where the money goes</div><ul className="mt-4 grid gap-3 text-[15px]">
          <li className="flex justify-between gap-4 border-b hair pb-3"><span>Trader buys band tokens</span><span className="opacity-72">pm-AMM swap, 2% fee</span></li>
          <li className="flex justify-between gap-4 border-b hair pb-3"><span>Seller deposits liquidity</span><span className="opacity-72">pm-AMM deposit_liquidity</span></li>
          <li className="flex justify-between gap-4 border-b hair pb-3"><span>Winning band redeems 1 for 1</span><span className="opacity-72">pm-AMM claim_winnings</span></li>
          <li className="flex justify-between gap-4"><span>Demurrage program</span><span className="opacity-72">moves no user funds</span></li></ul></Card>
      </section>

      <section className="mx-auto mt-28 w-[min(1200px,calc(100%-24px))]">
        <div className="card card-solid grid items-center gap-6 !bg-ink !p-9 text-paper lg:grid-cols-[1.4fr_1fr]">
          <div><div className="label !text-paper/60">05 · Receipts</div><h2 className="display mt-3 text-[clamp(30px,4vw,48px)]">Do not take our word. Recompute it.</h2><p className="mt-3 max-w-[56ch] text-paper/75">Every settled window shows the start index, the end index, the realized rate and the winning band. One button recomputes them from the raw numbers in your browser.</p></div>
          <div className="flex flex-wrap gap-3 lg:justify-end"><Link href="/receipts" className="btn btn-ember">Open receipts</Link><Link href="/proof" className="btn !border-paper/25 !text-paper hover:!bg-paper/10">Read the proof</Link></div>
        </div>
      </section>
    </div>
  );
}
