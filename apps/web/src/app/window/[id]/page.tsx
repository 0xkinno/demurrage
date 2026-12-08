"use client";
import Link from "next/link";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PublicKey } from "@solana/web3.js";
import { bandLabel, bandsFromEdges, planCap, quoteBuy } from "@demurrage/core";
import { Card, CopyChip, Notice, SectionLabel, Skeleton, Stat, dur, fmtTime, pct, short, useFetch, useNow, usd } from "@/components/ui";
import { BandBars, RuleCard, Recompute, type Snap } from "@/components/WindowBits";
import { sendIxs, useActor, useNetwork } from "@/lib/actor";
import { dem } from "@/lib/chain";
import { ataSetup, buyIx, claimIx, depositIx, holdings, musdcBalance } from "@/lib/pmtx";
import { EXPLORER, REHEARSAL_LABEL, SHORT_WINDOW_LABEL, isShortWindow } from "@/lib/env";

function costForTokens(pricing: NonNullable<Snap["windows"][number]["legs"][number]["pricing"]>, now: number, targetTokens: number) {
  let lo = 0, hi = 5e9; // raw base units of mUSDC
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (quoteBuy(pricing, now, mid, "yes").tokens < targetTokens) lo = mid; else hi = mid; }
  return hi;
}

function Window({ id }: { id: number }) {
  const { cluster } = useNetwork(); const actor = useActor(); const q = useSearchParams(); const now = useNow();
  const { data, error, loading, reload } = useFetch<Snap>("/api/windows", 10000);
  const w = data?.windows.find((x) => x.id === id);
  const [size, setSize] = useState(q.get("size") ?? "10000"); const [ceiling, setCeiling] = useState("25"); const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null); const [sigs, setSigs] = useState<{ label: string; sig: string }[]>([]);
  const [bal, setBal] = useState<number | null>(null); const [held, setHeld] = useState<{ market: string; yes: number; no: number }[]>([]);
  const [lpAmt, setLpAmt] = useState("50"); const [lpLegs, setLpLegs] = useState<number[]>([]);

  const refresh = useCallback(async () => {
    if (!actor.publicKey || !w) return;
    setBal(await musdcBalance(actor.publicKey).catch(() => null));
    setHeld(await holdings(actor.publicKey, w.legs.map((l) => l.market).filter(Boolean)).catch(() => []));
  }, [actor.publicKey, w]);
  useEffect(() => { refresh(); }, [refresh]);

  const plan = useMemo(() => {
    if (!w) return null;
    const sizeUsd = Number(size) || 0; const ceilBps = (Number(ceiling) || 0) * 100;
    const items = planCap({ sizeUsd, durationSec: w.endTs - w.startTs, ceilingBps: ceilBps, edges: w.edges }).filter((p) => p.tokens > 0.0001);
    return items.map((p) => {
      const leg = w.legs[p.band]; const target = p.tokens * 1e6;
      if (!leg?.pricing) return { ...p, cost: 0, impactBps: 0, minOut: 0, ok: false };
      const cost = costForTokens(leg.pricing, now, target); const qt = quoteBuy(leg.pricing, now, cost, "yes");
      return { ...p, cost, impactBps: qt.impactBps, minOut: Math.floor(qt.tokens * 0.99), ok: true };
    });
  }, [w, size, ceiling, now]);
  const total = plan?.reduce((a, p) => a + p.cost, 0) ?? 0; const maxImpact = plan?.reduce((a, p) => Math.max(a, p.impactBps), 0) ?? 0;
  const needAck = maxImpact > 500;

  const run = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label); setErr(null);
    try { const s = await fn(); if (s) setSigs((x) => [...x, { label, sig: s }]); await reload(); await refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const buyRef = useRef<(() => Promise<void>) | null>(null);
  // "Try it free": burner wallet, faucet and one buy above the first edge, started by ?try=1
  const tryMode = q.get("try") === "1"; const tried = useRef(false); const seeded = useRef(false);
  useEffect(() => { if (tryMode && w && !seeded.current) { seeded.current = true; setCeiling(String(Math.max(1, w.edges[0] / 100))); setSize(q.get("size") ?? "300"); } }, [tryMode, w, q]);
  useEffect(() => {
    if (!tryMode || tried.current || !w || w.settled || w.endTs - now <= 0 || !plan || !plan.length || !seeded.current) return;
    if (!actor.publicKey) { actor.useTestWallet(); return; }
    if (bal === null) return;
    tried.current = true;
    (async () => { try { if (bal < 20) await run("Faucet", () => actor.faucet()); await buyRef.current?.(); } catch (e) { setErr((e as Error).message); } })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tryMode, w, plan, actor.publicKey, bal, now]);
  if (cluster === "mainnet") return <div className="mx-auto w-[min(900px,calc(100%-24px))] pt-14"><Notice tone="warn" title="Mainnet is read-only in this build">Switch to Devnet rehearsal to use window {id}.</Notice></div>;
  if (loading) return <div className="mx-auto w-[min(1200px,calc(100%-24px))] pt-14"><Card lift={false}><Skeleton h={260} /></Card></div>;
  if (error || !w) return <div className="mx-auto w-[min(900px,calc(100%-24px))] pt-14"><Notice tone="error" title={error ? "Could not read the window" : `Window ${id} does not exist`}>{error ?? "Check the link, or open the windows list."} <Link className="link" href="/windows">Back to windows</Link></Notice></div>;

  const left = w.endTs - now; const expired = left <= 0; const bands = bandsFromEdges(w.edges);
  const connected = !!actor.publicKey;
  const winnerMarket = w.settled ? w.legs[w.winningLeg]?.market : null; const winnerHeld = held.find((h) => h.market === winnerMarket);
  const unresolvedLegs = w.settled ? w.legs.filter((l) => !l.resolved) : [];

  const buy = () => run("Cap bought", async () => {
    if (!actor.publicKey || !plan) return;
    let last = "";
    for (let i = 0; i < plan.length; i++) {
      const p = plan[i]; const leg = w.legs[p.band]; const market = new PublicKey(leg.market);
      const ixs = [...(i === 0 ? [] : []), ...(await ataSetup(actor.publicKey, market)), await buyIx(actor.publicKey, market, BigInt(Math.ceil(p.cost)), BigInt(p.minOut))];
      last = await sendIxs(actor, ixs, (s) => setBusy(`Band ${p.band}: ${s}`)); setSigs((x) => [...x, { label: `Bought band ${p.band}`, sig: last }]);
    }
    return undefined;
  });
  buyRef.current = buy as unknown as () => Promise<void>;
  const settle = () => run("Settled", () => sendIxs(actor, [dem.settle({ settler: actor.publicKey!, windowId: w.id, groupId: BigInt(w.groupId), indexAccount: new PublicKey(w.indexAccount) })]));
  const cascade = () => run("Cascaded", () => sendIxs(actor, unresolvedLegs.map((l) => dem.cascade({ windowId: w.id, groupId: BigInt(w.groupId), legIndex: l.index, market: new PublicKey(l.market) }))));
  const claim = () => run("Claimed", async () => sendIxs(actor, [await claimIx(actor.publicKey!, new PublicKey(winnerMarket!))]));
  const deposit = () => run("Liquidity written", async () => {
    let last = ""; const raw = BigInt(Math.round(Number(lpAmt) * 1e6));
    for (const i of lpLegs) { last = await sendIxs(actor, [await depositIx(actor.publicKey!, new PublicKey(w.legs[i].market), raw)], (s) => setBusy(`Band ${i}: ${s}`)); setSigs((x) => [...x, { label: `Deposited band ${i}`, sig: last }]); }
  });
  const ex = EXPLORER("devnet");

  return (
    <div className="mx-auto w-[min(1200px,calc(100%-24px))] pt-14">
      <div className="flex flex-wrap items-center gap-3"><Link href="/windows" className="link text-[14px]">Windows</Link><span className="opacity-40">/</span><span className="label">Window {w.id}</span></div>
      <h1 className="display mt-4 text-[clamp(36px,5vw,64px)]">{w.settled ? `Settled at ${pct(w.realizedBps)} a year` : expired ? "Ready to settle" : `Closes in ${dur(left)}`}</h1>
      <div className="mt-4 flex flex-wrap gap-2.5"><span className="pill"><span className="dot dot-ember" />{REHEARSAL_LABEL}</span>{isShortWindow(w) ? <span className="pill">{SHORT_WINDOW_LABEL}</span> : null}<span className="pill num">{fmtTime(w.startTs)} to {fmtTime(w.endTs)}</span>{!w.settled ? <span className="pill">Share this cap <CopyChip label="copy link" value={`https://dial.to/?action=solana-action:${encodeURIComponent(`${typeof window !== "undefined" ? window.location.origin : ""}/api/actions/cap?window=${w.id}&leg=${Math.max(0, w.legCount - 1)}&amount=5`)}`} /></span> : null}<a className="pill link" href={ex.addr(w.group)} target="_blank" rel="noreferrer">pm-AMM group {short(w.group)}</a></div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="grid content-start gap-6">
          <div data-tour="window"><Card lift={false} solid>
            <div className="flex items-center justify-between"><div className="label">Bands · prices sum to one</div>
              {!w.settled && w.ifSettledNow ? <div className="text-[13px]">If it settled now: <b className="num">band {w.ifSettledNow.band}</b> at <span className="num">{pct(w.ifSettledNow.realizedBps)}</span></div> : null}</div>
            <div className="mt-4"><BandBars w={w} highlight={!w.settled ? w.ifSettledNow?.band ?? null : null} /></div>
          </Card></div>
          <RuleCard w={w} />
          <Recompute w={w} />
        </div>

        <div className="grid content-start gap-6">
          <Card lift={false} solid>
            <div className="label">Cap it · ticket</div>
            {w.settled || expired ? <p className="mt-3 text-[14.5px] opacity-70">This window is closed to new caps.</p> : (
              <>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5"><span className="label">Position size (USD)</span><input className="input num" inputMode="decimal" value={size} onChange={(e) => setSize(e.target.value)} /></label>
                  <label className="grid gap-1.5"><span className="label">Ceiling (% a year)</span><input className="input num" inputMode="decimal" value={ceiling} onChange={(e) => setCeiling(e.target.value)} /></label>
                </div>
                <div className="mt-5 overflow-x-auto"><table className="w-full text-[13.5px]"><thead><tr className="label text-left"><th className="pb-2 font-medium">Band</th><th className="pb-2 text-right font-medium">Pays if wins</th><th className="pb-2 text-right font-medium">Cost</th><th className="pb-2 text-right font-medium">Impact</th></tr></thead>
                  <tbody>{plan?.length ? plan.map((p) => <tr key={p.band} className="border-t hair"><td className="py-2.5">{bandLabel(bands[p.band])}</td><td className="num text-right">{usd(p.tokens)}</td><td className="num text-right">{usd(p.cost / 1e6)}</td><td className={`num text-right ${p.impactBps > 500 ? "font-bold text-emberink" : ""}`}>{(p.impactBps / 100).toFixed(2)}%</td></tr>) : <tr><td colSpan={4} className="py-4 opacity-72">Enter a ceiling below the top band to see the bands that pay.</td></tr>}</tbody></table></div>
                <div className="mt-4 flex items-end justify-between border-t hair pt-4"><Stat label="Total cost (2% fee included)" value={usd(total / 1e6)} /><div className="text-right text-[12.5px] opacity-72">minOutput = 99% of quote<br />worst impact {(maxImpact / 100).toFixed(2)}%</div></div>
                {needAck ? <label className="mt-4 flex items-start gap-3 rounded-xl bg-ember/10 p-3 text-[13.5px]"><input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />Price impact is above 5% on at least one band. I understand the pool is thin and accept the price.</label> : null}
                <div className="mt-5 grid gap-3">
                  {!connected ? <button className="btn btn-primary" onClick={actor.openPicker}>Connect to buy a cap</button> : <button className="btn btn-primary" disabled={!!busy || !plan?.length || (needAck && !ack) || (bal !== null && total / 1e6 > bal)} onClick={buy}>{busy ?? "Buy cap, sign once per band"}</button>}
                  {connected && bal !== null ? <div className="flex items-center justify-between text-[13px] opacity-75"><span className="num">{bal.toFixed(2)} mUSDC in wallet</span><button className="link" onClick={() => run("Faucet", async () => { await actor.faucet(); })}>Get 1,000 mUSDC</button></div> : null}
                </div>
              </>
            )}
          </Card>

          <Card lift={false} solid>
            <div className="label">Settle · claim</div>
            {!w.settled && !expired ? <p className="mt-3 text-[14.5px] opacity-75">Countdown {dur(left)}. When the window ends, anyone can press Settle.</p> : null}
            {!w.settled && expired ? <><p className="mt-3 text-[14.5px] opacity-75">Anyone can settle this. You pay about 0.00001 SOL.</p><button className="btn btn-ember mt-4 w-full" disabled={!connected || !!busy} onClick={settle}>{connected ? busy ?? "Settle this window" : "Connect to settle"}</button>{!connected ? <button className="btn btn-ghost mt-2 w-full" onClick={actor.openPicker}>Connect</button> : null}</> : null}
            {w.settled ? (
              <div className="mt-3 grid gap-3">
                <p className="text-[14.5px] opacity-80">Winning band {w.winningLeg}: {bandLabel(bands[w.winningLeg])} a year. Settled by the program {w.tSettle - w.endTs} s after the end.</p>
                {unresolvedLegs.length ? <button className="btn btn-ghost" disabled={!connected || !!busy} onClick={cascade}>Finish resolving {unresolvedLegs.length} legs</button> : null}
                {winnerHeld && winnerHeld.yes > 0 ? <button className="btn btn-primary" disabled={!!busy || unresolvedLegs.length > 0} onClick={claim}>{unresolvedLegs.length ? "Resolve legs first" : `Claim ${usd(winnerHeld.yes / 1e6)} mUSDC`}</button> : <p className="text-[13.5px] opacity-72">{connected ? "This wallet holds no tokens on the winning band." : "Connect the wallet that bought the cap to claim."}</p>}
              </div>
            ) : null}
          </Card>

          {!w.settled && !expired ? (
            <Card lift={false} solid>
              <div className="label">Write caps · for JLP holders</div>
              <p className="mt-3 text-[14px] leading-relaxed opacity-75">Deposit mUSDC into band legs with pm-AMM <span className="mono">deposit_liquidity</span>, signed by your own wallet. You are paid by traders' swaps and lose only if the rate lands in a band you backed against. Claim leftovers with <span className="mono">claim_lp_residuals</span> after resolution.</p>
              <div className="mt-4 flex flex-wrap gap-2">{bands.map((b) => <button key={b.index} onClick={() => setLpLegs((x) => x.includes(b.index) ? x.filter((i) => i !== b.index) : [...x, b.index])} aria-pressed={lpLegs.includes(b.index)} className={`pill ${lpLegs.includes(b.index) ? "!bg-violet !text-white" : ""}`}>B{b.index}</button>)}</div>
              <div className="mt-3 flex gap-3"><input className="input num" aria-label="Amount per band in mUSDC" value={lpAmt} onChange={(e) => setLpAmt(e.target.value)} inputMode="decimal" /><button className="btn btn-ghost" disabled={!connected || !!busy || !lpLegs.length} onClick={deposit}>{busy ? "Working" : "Deposit"}</button></div>
            </Card>
          ) : null}
          {err ? <Notice tone="error" title="That did not go through">{err}</Notice> : null}
          {sigs.length ? <Card lift={false} solid><div className="label">Your signatures</div><ul className="mt-3 grid gap-2 text-[13.5px]">{sigs.map((s) => <li key={s.sig} className="flex justify-between gap-3"><span>{s.label}</span><a className="link mono" href={ex.tx(s.sig)} target="_blank" rel="noreferrer">{short(s.sig, 6)}</a></li>)}</ul></Card> : null}
        </div>
      </div>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Suspense><Window id={Number(id)} /></Suspense>;
}
