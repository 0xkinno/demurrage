/**
 * Solana Action (Blink): "Cap this position". A shared link opens a wallet-ready ticket that buys the YES side of one
 * band of a window. Devnet rehearsal. GET describes the action, POST returns an unsigned transaction for the wallet to sign.
 * Example: /api/actions/cap?window=3&leg=2&amount=5
 */
import { NextResponse } from "next/server";
import { ComputeBudgetProgram, PublicKey, Transaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { DEVNET_MUSDC, PM_AMM_PROGRAM, pm } from "@demurrage/client";
import { bandLabel, bandsFromEdges, quoteBuy } from "@demurrage/core";
import { conn } from "@/lib/server";
import { dem, readSnapshot } from "@/lib/chain";
import { REHEARSAL_LABEL } from "@/lib/env";

export const dynamic = "force-dynamic";
const CORS = {
  "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding", "access-control-expose-headers": "X-Action-Version, X-Blockchain-Ids",
  "x-action-version": "2.1.3", "x-blockchain-ids": "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
};
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: CORS });
export const OPTIONS = () => new NextResponse(null, { status: 204, headers: CORS });

function params(req: Request) {
  const u = new URL(req.url);
  const num = (k: string, d: number) => { const v = Number(u.searchParams.get(k)); return Number.isFinite(v) && v > 0 ? v : d; };
  return { window: Math.floor(num("window", 0)), leg: Math.floor(Number(u.searchParams.get("leg") ?? 0)), amount: Math.min(num("amount", 5), 50), origin: u.origin };
}

async function load(windowId: number, leg: number) {
  const snap = await readSnapshot(conn("devnet"));
  const w = snap.windows.find((x) => x.id === windowId);
  if (!w) throw new Error(`Window ${windowId} not found`);
  if (leg < 0 || leg >= w.legCount) throw new Error("Band out of range");
  return w;
}

export async function GET(req: Request) {
  const p = params(req);
  try {
    const w = await load(p.window, p.leg);
    const band = bandsFromEdges(w.edges)[p.leg];
    const open = !w.settled && Date.now() / 1000 < w.endTs;
    const base = `${p.origin}/api/actions/cap?window=${p.window}&leg=${p.leg}`;
    return json({
      type: "action",
      icon: `${p.origin}/icon.svg`,
      title: `Cap the SOL borrow rate: window ${p.window}`,
      description: `${REHEARSAL_LABEL} Buy the band ${bandLabel(band)} a year. If Jupiter's realized borrow rate lands there, the band pays 1 for 1. Settles itself from Jupiter's custody index.`,
      label: "Cap it",
      disabled: !open,
      links: { actions: [1, 5, 20].map((a) => ({ type: "transaction", label: `Buy ${a} mUSDC`, href: `${base}&amount=${a}` })) },
      ...(open ? {} : { error: { message: "This window is closed to new caps." } }),
    });
  } catch (e) { return json({ message: (e as Error).message }, 404); }
}

export async function POST(req: Request) {
  const p = params(req);
  try {
    const body = await req.json();
    const account = new PublicKey(body.account);
    const w = await load(p.window, p.leg);
    const now = Math.floor(Date.now() / 1000);
    if (w.settled || now >= w.endTs) return json({ message: "This window is closed to new caps." }, 400);
    const leg = w.legs[p.leg]; if (!leg.pricing) return json({ message: "Market not ready" }, 400);
    const q = quoteBuy(leg.pricing, now, p.amount, "yes");
    const minOut = BigInt(Math.floor(q.tokens * 1e6 * 0.97));
    const market = new PublicKey(leg.market);
    const { PmAmmClient, PROTOCOL_DAO } = await import("@pm-amm/sdk");
    const client = PmAmmClient.readOnly(conn("devnet"), PM_AMM_PROGRAM, DEVNET_MUSDC);
    const auth = dem.pdas.authority();
    const mk = (mint: PublicKey, owner: PublicKey) => createAssociatedTokenAccountIdempotentInstruction(account, getAssociatedTokenAddressSync(mint, owner, true), owner, mint);
    const swap = await client.ix.swap({ signer: account, market, direction: "usdcToYes", amountIn: BigInt(Math.round(p.amount * 1e6)), minOutput: minOut, creatorAuthority: auth });
    const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
      mk(pm.yesMint(market), account), mk(pm.noMint(market), account), mk(DEVNET_MUSDC, account), mk(DEVNET_MUSDC, auth), mk(DEVNET_MUSDC, PROTOCOL_DAO), swap);
    const c = conn("devnet"); const { blockhash } = await c.getLatestBlockhash();
    tx.feePayer = account; tx.recentBlockhash = blockhash;
    return json({ type: "transaction", transaction: tx.serialize({ requireAllSignatures: false }).toString("base64"),
      message: `Buying band ${p.leg} of window ${p.window} with ${p.amount} mUSDC, about ${q.tokens.toFixed(2)} band tokens. ${REHEARSAL_LABEL}` });
  } catch (e) { return json({ message: (e as Error).message }, 400); }
}
