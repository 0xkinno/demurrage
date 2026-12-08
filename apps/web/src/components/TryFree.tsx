"use client";
import Link from "next/link";
import { useFetch } from "./ui";
import type { Snap } from "./WindowBits";

/** One tap: burner wallet, the PREDICT devnet faucet and a buy on the open window. Hidden when no window is open. */
export function TryFree({ className = "btn btn-ember", label = "Try it free", initialSnap = null }: { className?: string; label?: string; initialSnap?: Snap | null }) {
  const { data } = useFetch<Snap>("/api/windows", 30000, initialSnap);
  const now = Math.floor(Date.now() / 1000);
  const open = data?.windows.filter((w) => !w.settled && w.endTs - now > 90).sort((a, b) => b.endTs - a.endTs)[0];
  if (!open) return null;
  return <Link href={`/window/${open.id}?try=1&size=300`} className={className} title="Makes a throwaway wallet, gets free test dollars and buys a band for you">{label}</Link>;
}
