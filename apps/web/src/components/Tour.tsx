"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import type { Snap } from "./WindowBits";

interface Step { key: string; title: string; text: string; sel: string; path: (s: Snap | null) => string }
const STEPS: Step[] = [
  { key: "bill", title: "1. The bill", text: "A real Jupiter position, decoded from raw account bytes. The borrow fee we compute matches Jupiter's own figure to the cent.", sel: "[data-tour=bill]", path: () => "/app" },
  { key: "cap", title: "2. Cap it", text: "Each window is a pm-AMM group market on a borrow rate. Bands above your ceiling are what you buy, so a rate spike pays you.", sel: "[data-tour=cap]", path: () => "/windows" },
  { key: "window", title: "3. The window", text: "Pick a ceiling and a size. The ticket shows the cost and the band prices. Rehearsal on devnet: index copied from mainnet.", sel: "[data-tour=window]", path: (s) => { const w = s?.windows.find((x) => !x.settled) ?? s?.windows[0]; return w ? `/window/${w.id}` : "/windows"; } },
  { key: "settle", title: "4. Anyone settles", text: "When the window ends, any wallet settles it. The group resolves by a program-derived key, so there is no key to bribe and no committee.", sel: "[data-tour=window]", path: (s) => { const w = s?.windows.find((x) => x.settled && x.winningLeg >= 1) ?? s?.windows.find((x) => x.settled); return w ? `/window/${w.id}` : "/windows"; } },
  { key: "match", title: "5. Recompute: MATCH", text: "Your browser redoes the integer math from the two indexes and checks it against what the program stored and what the pm-AMM group says.", sel: "[data-tour=recompute]", path: () => "/receipts" },
  { key: "proof", title: "6. Proof", text: "Every number comes from a script run against real binaries and the chain: fork settlements, devnet windows, and the resolver key count.", sel: "[data-tour=proof]", path: () => "/proof" },
];
const HOLD_MS = 7500;

export function Tour() {
  const router = useRouter(); const pathname = usePathname();
  const [active, setActive] = useState(false); const [render, setRender] = useState(false);
  const [i, setI] = useState(0); const [snap, setSnap] = useState<Snap | null>(null);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("tour") === "1" && !started.current) { started.current = true; setRender(q.get("render") === "1"); setActive(true); setI(0); }
  }, []);
  useEffect(() => { if (active && !snap) fetch("/api/windows").then((r) => r.json()).then(setSnap).catch(() => {}); }, [active, snap]);

  const step = STEPS[i];
  const target = useMemo(() => (step ? step.path(snap) : "/"), [step, snap]);
  useEffect(() => { if (active && snap !== null || (active && i === 0)) { if (step && pathname !== target.split("?")[0]) router.push(target + (render ? "?render=1" : "")); } }, [active, i, target, snap]); // eslint-disable-line react-hooks/exhaustive-deps

  const measure = useCallback(() => {
    if (!active || !step) return;
    const el = document.querySelector(step.sel) as HTMLElement | null;
    if (!el) { setRect(null); return; }
    el.scrollIntoView({ block: "center", behavior: "auto" });
    const r = el.getBoundingClientRect(); const pad = 10;
    setRect({ x: Math.max(8, r.left - pad), y: Math.max(8, r.top - pad), w: Math.min(window.innerWidth - 16, r.width + pad * 2), h: Math.min(window.innerHeight - 16, r.height + pad * 2) });
  }, [active, step]);
  useEffect(() => {
    if (!active) return; setRect(null);
    const t1 = setTimeout(measure, 700), t2 = setTimeout(measure, 1800); const on = () => measure();
    window.addEventListener("resize", on); window.addEventListener("scroll", on, true);
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener("resize", on); window.removeEventListener("scroll", on, true); };
  }, [active, i, pathname, measure]);

  useEffect(() => {
    if (!active || !render) return;
    const t = setTimeout(() => { if (i < STEPS.length - 1) setI(i + 1); else { document.body.setAttribute("data-tour-done", "1"); setActive(false); } }, HOLD_MS + (i === 0 ? 1500 : 0));
    return () => clearTimeout(t);
  }, [active, render, i]);

  const start = () => { setRender(false); setI(0); setActive(true); };
  const stop = () => setActive(false);
  if (!active) return <button type="button" onClick={start} className="btn btn-ghost btn-sm" aria-label="Start the guided tour">Tour</button>;

  const below = rect ? rect.y + rect.h + 190 < window.innerHeight : false;
  const capStyle: React.CSSProperties = rect
    ? { left: Math.min(Math.max(16, rect.x), Math.max(16, window.innerWidth - 400)), top: below ? rect.y + rect.h + 14 : Math.max(16, rect.y - 176) }
    : { left: "50%", top: "50%", transform: "translate(-50%,-50%)" };
  return (
    <>
      {!render ? <button type="button" onClick={stop} className="btn btn-ghost btn-sm" aria-label="End the tour">End tour</button> : null}
      {createPortal(<div className="pointer-events-none fixed inset-0 z-[90]">
        {rect ? <div className="absolute rounded-2xl transition-all duration-500" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, boxShadow: "0 0 0 9999px rgba(11,7,32,.74)", outline: "2px solid #FF6A1F", outlineOffset: 2 }} /> : <div className="absolute inset-0 bg-[rgba(11,7,32,.6)]" />}
        <div role="dialog" aria-label={step.title} className="pointer-events-auto absolute w-[min(380px,calc(100vw-32px))] rounded-2xl border border-[#16121F]/15 bg-[#F2F0EB] p-5 shadow-2xl" style={capStyle}>
          <div className="label">{step.title}</div>
          <p className="mt-2 text-[15px] leading-relaxed text-[#16121F]">{step.text}</p>
          {!render ? <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex gap-1.5" aria-label={`Step ${i + 1} of ${STEPS.length}`}>{STEPS.map((s, k) => <span key={s.key} className={`h-1.5 w-6 rounded-full ${k === i ? "bg-[#FF6A1F]" : "bg-[#16121F]/20"}`} />)}</div>
            <div className="flex gap-2"><button className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>{i < STEPS.length - 1 ? <button className="btn btn-primary btn-sm" onClick={() => setI(i + 1)}>Next</button> : <button className="btn btn-primary btn-sm" onClick={stop}>Done</button>}</div>
          </div> : null}
        </div>
      </div>, document.body)}
    </>
  );
}
