"use client";
import Link from "next/link";
import { Card, Icon, Notice, SectionLabel, useFetch } from "@/components/ui";
import { REHEARSAL_LABEL } from "@/lib/env";
import type { Snap } from "@/components/WindowBits";

export default function Judge() {
  const win = useFetch<Snap>("/api/windows", 20000);
  const open = win.data?.windows.find((w) => !w.settled);
  const settled = win.data?.windows.find((w) => w.settled);
  const steps: [string, string, string, string][] = [
    ["Paste your own address", "See your real Jupiter borrow bill, computed from the raw position account, next to Jupiter's own figure.", "/app", "Open Your bill"],
    ["Read the live index", "SOL borrow rate per hour and utilization, read straight from Jupiter's custody account.", "/", "See the strip"],
    ["Cap a bill on the rehearsal", `Switch to Devnet rehearsal, press one-tap test wallet, get mUSDC, buy the bands above your ceiling. ${REHEARSAL_LABEL}`, open ? `/window/${open.id}` : "/windows", open ? `Open window ${open.id}` : "Open windows"],
    ["Settle as an outsider", "When the window ends, press Settle with any wallet. The pm-AMM resolve is signed by the program's PDA, not by you.", settled ? `/window/${settled.id}` : "/windows", "See a settled window"],
    ["Recompute", "One button reruns the integer math in your browser and checks the pm-AMM group agrees.", "/receipts", "Open receipts"],
    ["Try to break it", "The refusals are real: settle early, wrong account, double settle, backwards index. Each is listed with its decoded error.", "/proof", "Open proof"],
  ];
  return (
    <div className="mx-auto w-[min(1000px,calc(100%-24px))] pt-14">
      <SectionLabel n="06">For judges</SectionLabel>
      <h1 className="display mt-4 text-[clamp(38px,5.4vw,68px)]">Sixty seconds, six steps.</h1>
      <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed opacity-75">Nothing to install. Steps 1, 2, 5 and 6 are read-only on mainnet data. Step 3 and 4 use a throwaway test wallet on devnet.</p>
      <ol className="mt-10 grid gap-4">
        {steps.map(([t, d, href, cta], i) => (
          <li key={t}><Card><div className="flex flex-wrap items-center gap-5"><span className="display num grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink text-[22px] text-paper">{i + 1}</span>
            <div className="min-w-[240px] flex-1"><div className="display text-[26px]">{t}</div><p className="mt-1 text-[14.5px] leading-relaxed opacity-75">{d}</p></div>
            <Link href={href} className="btn btn-ghost">{cta}</Link></div></Card></li>
        ))}
      </ol>
      <h2 className="display mt-16 text-[32px]">What is live, rehearsed and designed</h2>
      <Card lift={false} solid className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[640px] text-[14px]"><thead><tr className="label text-left"><th className="pb-3 font-medium">Path</th><th className="font-medium">Reads</th><th className="font-medium">Resolves by</th><th className="font-medium">Money</th><th className="font-medium">Status</th></tr></thead><tbody>
          <tr className="border-t hair"><td className="py-3 font-bold">Your bill, live index</td><td>Jupiter custody and position accounts, mainnet</td><td>not applicable</td><td>none, read-only</td><td><span className="pill !h-7 !bg-green !text-white">live</span></td></tr>
          <tr className="border-t hair"><td className="py-3 font-bold">Devnet rehearsal</td><td>IndexMirror copied from mainnet custody by the recorder</td><td>program PDA, from the mirror</td><td>mUSDC from the faucet</td><td><span className="pill !h-7">rehearsal</span></td></tr>
          <tr className="border-t hair"><td className="py-3 font-bold">Mainnet fork</td><td>Jupiter's real custody bytes, real pm-AMM binary</td><td>program PDA, from the account read in the same transaction</td><td>test tokens</td><td><span className="pill !h-7">tested</span></td></tr>
          <tr className="border-t hair"><td className="py-3 font-bold">Mainnet self-settling</td><td>Jupiter custody directly</td><td>program PDA</td><td>real USDC</td><td><span className="pill !h-7 !bg-ember/20">designed, not live</span></td></tr>
        </tbody></table>
      </Card>
      <div className="mt-8"><Notice tone="info" title="Why the program is not on mainnet yet">Deploying costs about 1.8 SOL of refundable rent plus window rent. The submission runs on a capped budget, so the mainnet program is documented as the next step with its measured size and rent. Nothing here claims otherwise.</Notice></div>
      <p className="mt-6 text-[13px] opacity-60"><Icon.anchor size={14} /> </p>
    </div>
  );
}
