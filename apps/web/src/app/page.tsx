"use client";
import Link from "next/link";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { Harbour } from "@/components/Harbour";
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

const TINTS = [
  { bg: "linear-gradient(160deg,#ECE6FB,#E2D9F7)", edge: "rgba(107,46,230,.28)" },
  { bg: "linear-gradient(160deg,#FFEBDD,#FFDCC4)", edge: "rgba(255,106,31,.34)" },
  { bg: "linear-gradient(160deg,#DFF3EA,#CBEADB)", edge: "rgba(12,143,102,.32)" },
];

function Flow() {
  const steps = [["Jupiter custody account", "cumulative_interest_rate, the field that bills every position on the pool.", "read"], ["Demurrage program", "Reads the index twice, divides, picks the band. Holds no funds.", "compute"], ["pm-AMM group", "The program is the pm-AMM authority and resolves the group by CPI.", "resolve"]];
  return (
    <div className="grid gap-3">
      {steps.map(([t, d, k], i) => (
        <div key={t} className="relative">
          <div className="rounded-2xl border hair bg-white/75 p-4 backdrop-blur"><div className="label">{k}</div><div className="display mt-1 text-[22px]">{t}</div><p className="mt-1 text-[13.5px] leading-relaxed opacity-75">{d}</p></div>
          {i < 2 ? <svg className="mx-auto block" width="24" height="26" viewBox="0 0 24 26" aria-hidden><motion.path d="M12 2v18m-6-6 6 7 6-7" stroke="#FF6A1F" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.2 + i * 0.3 }} /></svg> : null}
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  void defaultEdges; void ({} as CurveState);
  const steps = [
    { n: "01", label: "Your bill", h: "The price sits still. Your liquidation price does not.", p: "Jupiter's own support page says it: borrow fees accrue continuously and count against your collateral, so your liquidation price drifts toward the market while the chart is flat. Paste any address and we decode each position from its raw account bytes.", cta: ["/app", "See my own drift"], vis: (
      <Card solid lift={false} className="!bg-white/80"><div className="label">Model long, entry = 100, liquidation price over 7 days, price flat</div><div className="mt-3"><CreepPreview /></div>
        <div className="mt-2 flex gap-5 text-[13px]"><span className="flex items-center gap-2"><i className="h-[3px] w-5 rounded bg-violet" />at today's SOL rate</span><span className="flex items-center gap-2"><i className="h-0 w-5 border-t-2 border-dashed border-ember" />at four times the rate</span></div>
        <p className="mt-3 text-[12.5px] opacity-72">Illustration on a model position (10x, collateral 10% of size). The rate is read live from Jupiter. Your real positions are on Your bill.</p></Card>) },
    { n: "02", label: "Cap it", h: "One market, four honest bands.", p: "A window is a pm-AMM group market. Each leg is a band of the annual borrow rate and the leg prices always sum to one. You buy the bands above your ceiling, in one signature. The payout steps up with the rate, which is the shape of an interest rate cap.", cta: ["/windows", "Open a window"], vis: <Card solid lift={false} className="!bg-white/80"><div className="label mb-3">Band ticket</div><BandPreview /></Card> },
    { n: "03", label: "Settles itself", h: "The account that bills you also settles you.", p: "The bill is size × (I_end − I_start) ÷ 1e9 and the settlement rate is the same subtraction. That is why the gap between what pays and what hurts is zero by construction. When the window ends, anyone presses Settle. Nobody decides who won.", cta: ["/judge", "Watch it settle"], vis: <Flow /> },
  ];
  return (
    <div className="relative">
      <section className="relative -mt-[76px]">
        <div className="relative h-[420px] overflow-hidden sm:h-[680px] lg:h-[820px]">
          <Harbour className="absolute inset-0 h-full w-full" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-paper to-transparent" />
          <div className="absolute left-0 right-0 top-[118px] mx-auto w-[min(1200px,calc(100%-24px))]">
            <motion.div initial="hidden" animate="show" variants={fadeUp} transition={{ duration: 0.6 }} className="pill !bg-paper/85 backdrop-blur"><span className="dot dot-ember" />Jupiter perps · PREDICT pm-AMM · Solana</motion.div>
          </div>
        </div>
        <div className="relative z-10 mx-auto -mt-[64px] w-[min(1200px,calc(100%-24px))] sm:-mt-[160px]">
          <motion.div initial="hidden" animate="show" variants={fadeUp} transition={{ duration: 0.8, delay: 0.1 }}
            className="card card-solid !rounded-[28px] !p-6 backdrop-blur-md sm:!p-9" style={{ background: "color-mix(in srgb, var(--color-paper) 93%, white)", borderStyle: "dashed", borderWidth: 1.5, boxShadow: "0 40px 80px -48px rgba(40,20,110,.5)" }}>
            <div className="grid items-end gap-8 lg:grid-cols-[1.25fr_1fr]">
              <div>
                <h1 className="display text-[clamp(44px,6.6vw,86px)]">Put a ceiling on your <span className="relative inline-block">borrow bill.<svg aria-hidden className="absolute -bottom-2 left-0 w-full" height="10" viewBox="0 0 300 10" preserveAspectRatio="none"><motion.path d="M2 6 Q40 1 80 6 T160 6 T240 6 T298 5" stroke="#FF6A1F" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeDasharray="1 9" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, delay: 1.1 }} /></svg></span></h1>
              </div>
              <div>
                <p className="max-w-[48ch] text-[17px] leading-relaxed opacity-80">Every hour you hold a perp on Jupiter you pay a borrow fee nobody can predict, and it comes out of your collateral. Demurrage caps it. The market that pays you settles itself from the exact Jupiter number that charged you.</p>
                <div className="mt-6 flex flex-wrap gap-3"><Link href="/app" className="btn btn-primary">Check my bill</Link><Link href="/judge" className="btn btn-ghost">Watch a window settle</Link></div>
              </div>
            </div>
          </motion.div>
          <Strip />
        </div>
      </section>

      <section id="how" className="mx-auto mt-28 w-[min(1200px,calc(100%-24px))] scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><SectionLabel n="00">How it works</SectionLabel><h2 className="display mt-4 max-w-[16ch] text-[clamp(34px,4.6vw,56px)]">Read it. Cap it. Let it settle.</h2></div>
          <p className="max-w-[42ch] text-[15.5px] leading-relaxed opacity-75">Three moves, one number. The index that bills your position is the index that pays your cap.</p></div>
        <div className="mt-10 grid gap-6 pb-6">
          {steps.map((s, i) => (
            <motion.article key={s.n} initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.7 }}
              className="relative grid items-center gap-8 overflow-hidden rounded-[30px] p-6 sm:p-10 lg:sticky lg:grid-cols-[1fr_1.05fr]" style={{ top: 92 + i * 22, background: TINTS[i].bg, border: `1.5px dashed ${TINTS[i].edge}`, boxShadow: "0 30px 60px -44px rgba(30,16,80,.45)" }}>
              <div className="relative z-10"><div className="label">{s.n} · {s.label}</div><h3 className="display mt-4 text-[clamp(30px,3.8vw,46px)]">{s.h}</h3><p className="mt-4 max-w-[50ch] text-[16px] leading-relaxed opacity-80">{s.p}</p><Link href={s.cta[0]} className="btn btn-ghost mt-6">{s.cta[1]}</Link></div>
              <div className="relative z-10">{s.vis}</div>
              <span aria-hidden className="display pointer-events-none absolute -bottom-10 -right-2 text-[220px] leading-none opacity-[0.05]">{s.n}</span>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-24 grid w-[min(1200px,calc(100%-24px))] gap-10 lg:grid-cols-[1fr_1fr]">
        <div>
          <SectionLabel n="04">Who sells caps</SectionLabel>
          <h2 className="display mt-4 text-[clamp(34px,4.6vw,56px)]">JLP holders are already long the rate.</h2>
          <p className="mt-5 max-w-[54ch] text-[16.5px] leading-relaxed opacity-75">The JLP pool earns 75% of the fees from the SOL, ETH and BTC markets, borrow fees included, according to Jupiter's docs. Selling a cap on the rate is a natural trade for them: they collect a premium, and the borrow income they already earn rises when the rate does.</p>
          <Link href="/windows" className="btn btn-ghost mt-7">Write caps</Link>
        </div>
        <Card><div className="label">Where the money goes</div><ul className="mt-4 grid gap-3 text-[15px]">
          <li className="flex justify-between gap-4 border-b hair pb-3"><span>Trader buys band tokens</span><span className="opacity-72">pm-AMM swap, 2% fee</span></li>
          <li className="flex justify-between gap-4 border-b hair pb-3"><span>Seller deposits liquidity</span><span className="opacity-72">pm-AMM deposit_liquidity</span></li>
          <li className="flex justify-between gap-4 border-b hair pb-3"><span>Winning band redeems 1 for 1</span><span className="opacity-72">pm-AMM claim_winnings</span></li>
          <li className="flex justify-between gap-4"><span>Demurrage program</span><span className="opacity-72">moves no user funds</span></li></ul></Card>
      </section>

      <section className="mx-auto mt-24 w-[min(1200px,calc(100%-24px))]">
        <div className="card card-solid relative grid items-center gap-6 overflow-hidden !bg-ink !p-9 text-paper sm:!p-12 lg:grid-cols-[1.4fr_1fr]">
          <svg aria-hidden className="pointer-events-none absolute -right-6 bottom-0 h-[130%] opacity-[0.12]" viewBox="0 0 300 300" fill="none" stroke="#F2F0EB" strokeWidth="3" strokeLinecap="round"><path d="M60 300 L84 70 M150 300 L126 70 M70 200 H140 M74 140 H136 M70 200 L136 140 M140 200 L74 140 M10 70 H290 M10 70 L90 36 M290 70 L170 36 M90 36 H170 M60 70 V150" /></svg>
          <div className="relative"><div className="label !text-paper/60">05 · Receipts</div><h2 className="display mt-3 text-[clamp(30px,4vw,48px)]">Do not take our word. Recompute it.</h2><p className="mt-3 max-w-[56ch] text-paper/75">Every settled window shows the start index, the end index, the realized rate and the winning band. One button recomputes all of it in your browser from the raw account bytes.</p></div>
          <div className="relative flex flex-wrap gap-3 lg:justify-end"><Link href="/receipts" className="btn btn-ember">Open receipts</Link><Link href="/proof" className="btn !border-paper/25 !text-paper hover:!bg-paper/10">Read the proof</Link></div>
        </div>
      </section>
    </div>
  );
}
