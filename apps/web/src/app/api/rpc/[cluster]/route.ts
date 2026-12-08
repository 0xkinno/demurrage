import { NextRequest, NextResponse } from "next/server";
import { rpcUrl } from "@/lib/server";

// Read-through JSON-RPC proxy so provider keys never reach the browser.
// Devnet may send transactions (rehearsal). Mainnet is read-only by construction.
const READ = new Set(["getAccountInfo", "getMultipleAccounts", "getBalance", "getTokenAccountBalance", "getTokenAccountsByOwner", "getLatestBlockhash", "getBlockHeight",
  "getSignatureStatuses", "getTransaction", "getSlot", "getBlockTime", "getRecentPrioritizationFees", "getMinimumBalanceForRentExemption", "getFeeForMessage",
  "getSignaturesForAddress", "getEpochInfo", "isBlockhashValid", "getVersion", "getTokenSupply", "getHealth"]);
const WRITE = new Set(["sendTransaction", "simulateTransaction", "getProgramAccounts"]); // getProgramAccounts is heavy, so devnet only

export async function POST(req: NextRequest, { params }: { params: Promise<{ cluster: string }> }) {
  const { cluster } = await params;
  if (cluster !== "mainnet" && cluster !== "devnet") return NextResponse.json({ error: "unknown cluster" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const calls = Array.isArray(body) ? body : [body];
  if (calls.length > 20) return NextResponse.json({ error: "too many calls in one batch" }, { status: 413 });
  if (Number(req.headers.get("content-length") ?? 0) > 200_000) return NextResponse.json({ error: "request too large" }, { status: 413 });
  for (const c of calls) {
    const m = c?.method as string | undefined;
    if (!m || !(READ.has(m) || (cluster === "devnet" && WRITE.has(m)) || (cluster === "mainnet" && m === "simulateTransaction")))
      return NextResponse.json({ jsonrpc: "2.0", id: c?.id ?? null, error: { code: -32601, message: `method not allowed on ${cluster}: ${m}` } }, { status: 403 });
  }
  const r = await fetch(rpcUrl(cluster), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  return new NextResponse(await r.text(), { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
