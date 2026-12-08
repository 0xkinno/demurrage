"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { DEVNET_MUSDC } from "@demurrage/client";
import { PickerCtx, rpcConnection, useActor, useNetwork } from "@/lib/actor";
import { Icon, short } from "./ui";
import { Tour } from "./Tour";

const LINKS = [["/#how", "How it works"], ["/windows", "Windows"], ["/receipts", "Receipts"], ["/judge", "Judge"]] as const;

function Mark() {
  return (
    <span className="flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden><rect width="28" height="28" rx="9" fill="#16121F" /><path d="M6 8h16" stroke="#FF6A1F" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 4" /><path d="M6 21c5 0 6-5 9-8s5-3 7-3" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" /><circle cx="22" cy="10" r="2" fill="#6B2EE6" /></svg>
      <span className="display hidden text-[22px] tracking-tight min-[480px]:inline">Demurrage</span>
    </span>
  );
}

function useBalances(pk: PublicKey | null, active: boolean) {
  const [b, setB] = useState<{ sol: number; usdc: number } | null>(null);
  useEffect(() => {
    if (!pk || !active) { setB(null); return; }
    let live = true;
    const run = async () => {
      try {
        const c = rpcConnection("devnet"); const ata = getAssociatedTokenAddressSync(DEVNET_MUSDC, pk);
        const [lam, tok] = await Promise.all([c.getBalance(pk), c.getTokenAccountBalance(ata).catch(() => null)]);
        if (live) setB({ sol: lam / 1e9, usdc: Number(tok?.value.uiAmount ?? 0) });
      } catch {}
    };
    run(); const t = setInterval(run, 15000); return () => { live = false; clearInterval(t); };
  }, [pk, active]);
  return b;
}

export function WalletCapsule() {
  const actor = useActor(); const { cluster } = useNetwork(); const { setOpen } = useContext(PickerCtx);
  const bal = useBalances(actor.publicKey, cluster === "devnet");
  if (!actor.publicKey) return <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><Icon.wallet size={18} />Connect</button>;
  return (
    <div className="flex items-center gap-2">
      <div className="pill hidden sm:inline-flex" title={actor.kind === "test" ? "Test wallet stored in this browser" : "Connected wallet"}>
        <span className="mono num text-[12.5px]">{short(actor.publicKey.toBase58())}</span>
        {bal ? <span className="num text-[12.5px] opacity-70">{bal.sol.toFixed(3)} SOL · {bal.usdc.toFixed(2)} mUSDC</span> : null}
      </div>
      <button className="btn btn-ghost btn-sm !px-3" onClick={() => actor.disconnect()} aria-label="Disconnect wallet" title="Disconnect"><Icon.power size={18} /></button>
    </div>
  );
}

export function WalletPicker() {
  const { open, setOpen } = useContext(PickerCtx); const w = useWallet(); const actor = useActor();
  if (!open) return null;
  const detected = w.wallets.filter((x) => x.readyState === "Installed");
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Connect a wallet">
      <button aria-label="Close" className="absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="card card-solid relative w-full max-w-[420px] !bg-paper">
        <div className="label">Connect</div>
        <h2 className="display mt-1 text-[28px]">Pick a wallet</h2>
        <div className="mt-4 grid gap-2.5">
          {detected.length === 0 ? <p className="text-[14px] opacity-70">No browser wallet detected. Use a test wallet below, or install Phantom, Solflare or Backpack.</p> : null}
          {detected.map((x) => (
            <button key={x.adapter.name} className="btn btn-ghost !justify-start" onClick={async () => { try { w.select(x.adapter.name); await x.adapter.connect(); setOpen(false); } catch {} }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.adapter.icon} alt="" width={22} height={22} />{x.adapter.name}
            </button>
          ))}
          <button className="btn btn-primary" onClick={() => { actor.useTestWallet(); setOpen(false); }}>One-tap test wallet (devnet)</button>
          <p className="text-[12.5px] leading-relaxed opacity-72">The test wallet is created in this browser for the devnet rehearsal. It never holds real funds. Mainnet screens are read-only and need no wallet.</p>
        </div>
      </div>
    </div>
  );
}

export function Nav() {
  const path = usePathname(); const { cluster, setCluster } = useNetwork();
  return (
    <>
      <header className="sticky top-3 z-50 mx-auto w-[min(1200px,calc(100%-24px))]">
        <nav aria-label="Primary" className="flex h-[60px] items-center justify-between gap-2 rounded-[14px] border hair bg-paper/80 px-3 sm:px-4 backdrop-blur-xl" style={{ boxShadow: "0 1px 0 rgba(255,255,255,.7) inset, 0 12px 30px -24px rgba(22,18,31,.5)" }}>
          <Link href="/" aria-label="Demurrage home"><Mark /></Link>
          <ul className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 xl:flex">
            {LINKS.map(([h, l]) => { const on = h !== "/#how" && path?.startsWith(h); return (
              <li key={h}><Link href={h} className={`rounded-xl px-3.5 py-2 text-[14.5px] font-medium transition-colors hover:bg-mist ${on ? "bg-mist" : ""}`}>{l}</Link></li>); })}
          </ul>
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="pill !px-1.5 !text-[11px] sm:!text-[12px]" role="group" aria-label="Network">
              <button className={`rounded-full px-2 py-0.5 ${cluster === "mainnet" ? "bg-ink text-paper" : ""}`} onClick={() => setCluster("mainnet")} aria-pressed={cluster === "mainnet"}>Mainnet</button>
              <button className={`rounded-full px-2 py-0.5 ${cluster === "devnet" ? "bg-ink text-paper" : ""}`} onClick={() => setCluster("devnet")} aria-pressed={cluster === "devnet"}><span className="sm:hidden">Devnet</span><span className="hidden sm:inline">Devnet rehearsal</span></button>
            </div>
            <div className="hidden sm:block"><Tour /></div>
            <WalletCapsule />
          </div>
        </nav>
      </header>
      <nav aria-label="Mobile" className="fixed inset-x-3 bottom-3 z-50 flex h-[62px] items-center justify-around rounded-[18px] border hair bg-paper/90 backdrop-blur-xl lg:hidden">
        {[["/", "Home", Icon.anchor], ["/app", "Bill", Icon.bill], ["/windows", "Windows", Icon.hourglass], ["/receipts", "Receipts", Icon.receipt], ["/judge", "Judge", Icon.settle]].map(([h, l, I]: any) => (
          <Link key={h} href={h} className={`flex min-h-[44px] min-w-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium ${path === h ? "text-violet" : "opacity-70"}`}><I size={20} />{l}</Link>
        ))}
      </nav>
    </>
  );
}

export function Footer() {
  return (
    <footer className="relative z-10 mx-auto mt-24 w-[min(1200px,calc(100%-24px))] pb-32 lg:pb-14">
      <div className="h-px w-full bg-ink/10" />
      <div className="mt-8 grid gap-8 md:grid-cols-[1.3fr_1fr_1fr]">
        <div><Mark /><p className="mt-3 max-w-[40ch] text-[14px] leading-relaxed opacity-70">Put a ceiling on your perp borrow bill. Settled by the same Jupiter number that charges you.</p></div>
        <div className="text-[14px]"><div className="label mb-2">Product</div><ul className="grid gap-1.5"><li><Link className="link" href="/app">Your bill</Link></li><li><Link className="link" href="/windows">Windows</Link></li><li><Link className="link" href="/receipts">Receipts</Link></li><li><Link className="link" href="/proof">Proof</Link></li></ul></div>
        <div className="text-[14px]"><div className="label mb-2">Honest labels</div><p className="leading-relaxed opacity-70">Devnet screens are a rehearsal: the index is copied from mainnet by a recorder. The settlement path is also proved on a fork against real Jupiter and pm-AMM bytes.</p></div>
      </div>
      <div className="mt-8 text-[12.5px] opacity-72">Built on the PREDICT pm-AMM. Jupiter and PREDICT are independent projects. Demurrage does not custody funds.</div>
    </footer>
  );
}
