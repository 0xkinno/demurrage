"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode, type PointerEvent, type CSSProperties } from "react";

export const usd = (n: number, d = 2) => `$${n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
export const pct = (bps: number, d = 2) => `${(bps / 100).toFixed(d)}%`;
export const short = (s: string, n = 4) => (s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);
export const fmtTime = (ts: number) => new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
export function dur(sec: number) {
  if (sec <= 0) return "0s"; const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (d) return `${d}d ${h}h`; if (h) return `${h}h ${m}m`; if (m) return `${m}m ${s}s`; return `${s}s`;
}

export function Card({ children, className = "", lift = true, solid = false, style }: { children: ReactNode; className?: string; lift?: boolean; solid?: boolean; style?: CSSProperties }) {
  const onMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`); e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
  }, []);
  return <div onPointerMove={onMove} style={style} className={`card ${lift ? "lift" : ""} ${solid ? "card-solid" : ""} ${className}`}>{children}</div>;
}

export function SectionLabel({ n, children }: { n: string; children: ReactNode }) {
  return <div className="label flex items-center gap-3"><span className="num">{n}</span><span aria-hidden className="h-px w-8 bg-current opacity-30" /><span>{children}</span></div>;
}

export function Stat({ label, value, sub, accent = false }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className={`display num mt-1 text-[34px] leading-none ${accent ? "text-emberink" : ""}`}>{value}</div>
      {sub ? <div className="mt-1.5 text-[13px] opacity-72">{sub}</div> : null}
    </div>
  );
}

export function useFetch<T>(url: string | null, every = 0, initial: T | null = null) {
  const [data, setData] = useState<T | null>(initial); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(!!url && !initial);
  const ref = useRef(0); const first = useRef(true);
  const load = useCallback(async () => {
    if (!url) return; const id = ++ref.current;
    try { const r = await fetch(url, { cache: "no-store" }); const j = await r.json(); if (id !== ref.current) return; if (!r.ok || j.ok === false) throw new Error(j.error ?? `HTTP ${r.status}`); setData(j); setError(null); }
    catch (e) { if (id === ref.current) setError((e as Error).message); } finally { if (id === ref.current) setLoading(false); }
  }, [url]);
  useEffect(() => { if (!(first.current && initial)) setLoading(!!url); first.current = false; load(); if (!every) return; const t = setInterval(load, every); return () => clearInterval(t); }, [load, every, url]);
  return { data, error, loading, reload: load };
}

export function useNow(ms = 1000) { const [n, setN] = useState(() => Math.floor(Date.now() / 1000)); useEffect(() => { const t = setInterval(() => setN(Math.floor(Date.now() / 1000)), ms); return () => clearInterval(t); }, [ms]); return n; }

export function Skeleton({ h = 20, w = "100%" }: { h?: number; w?: number | string }) {
  return <div aria-hidden style={{ height: h, width: w }} className="animate-pulse rounded-lg bg-mist" />;
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "ok" | "error"; title: string; children?: ReactNode }) {
  const c = { info: "var(--color-violet)", warn: "var(--color-emberink)", ok: "var(--color-green)", error: "#C0262D" }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className="rounded-2xl p-4" style={{ background: `color-mix(in srgb, ${c} 9%, white)`, border: `1px solid color-mix(in srgb, ${c} 30%, transparent)` }}>
      <div className="font-bold" style={{ color: c }}>{title}</div>
      {children ? <div className="mt-1 text-[14px] leading-relaxed opacity-80">{children}</div> : null}
    </div>
  );
}

export function CopyChip({ value, label }: { value: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return <button className="kbd cursor-pointer hover:bg-white" onClick={() => { navigator.clipboard?.writeText(value); setOk(true); setTimeout(() => setOk(false), 1200); }} aria-label={`Copy ${label ?? value}`}>{ok ? "copied" : label ?? value}</button>;
}

export const Icon = {
  bill: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>,
  ceiling: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 5h18" strokeDasharray="3 3" /><path d="M4 19c4 0 5-3 8-6s5-4 8-4" /></svg>,
  settle: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12.3 2.4 2.4 4.6-5" /></svg>,
  receipt: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 3h14v18l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6L5 21z" /><path d="M9 8h6M9 12h4" /></svg>,
  wallet: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v14H6.5A2.5 2.5 0 0 1 4 16.5z" /><path d="M18 9h2v6h-2a3 3 0 0 1 0-6z" /></svg>,
  power: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v8" /><path d="M7 6.5a7.5 7.5 0 1 0 10 0" /></svg>,
  anchor: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="5" r="2" /><path d="M12 7v13M6 11h12M5 14c0 3.5 3 6 7 6s7-2.5 7-6" /></svg>,
  hourglass: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" /></svg>,
  recompute: (p: { size?: number }) => <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" /></svg>,
};

/** Query string read after mount, so pages stay statically rendered and their HTML carries real data. */
export function useQuery() {
  const [q, setQ] = useState<URLSearchParams>(() => new URLSearchParams());
  useEffect(() => { setQ(new URLSearchParams(window.location.search)); }, []);
  return q;
}
