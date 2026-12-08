import { NextRequest, NextResponse } from "next/server";
import { Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { conn } from "@/lib/server";

/**
 * "Try it free" gas sponsor. A throwaway devnet wallet pays the network fees and token account rent for a visitor's throwaway wallet,
 * so one tap works without a SOL faucet. Devnet only, one small drip per wallet, and a cap per hour.
 */
export const dynamic = "force-dynamic";
const DRIP = 20_000_000; // 0.02 SOL
const HOURLY_CAP = 60;
const sent: number[] = [];

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { wallet?: string } | null;
  let to: PublicKey;
  try { to = new PublicKey(body?.wallet ?? ""); } catch { return NextResponse.json({ ok: false, error: "That is not a valid wallet." }, { status: 400 }); }
  const raw = process.env.SPONSOR_KEYPAIR_JSON; if (!raw) return NextResponse.json({ ok: false, error: "The sponsor wallet is not configured." }, { status: 503 });
  const now = Date.now(); while (sent.length && now - sent[0] > 3_600_000) sent.shift();
  if (sent.length >= HOURLY_CAP) return NextResponse.json({ ok: false, error: "The free test SOL for this hour is used up. Try again later." }, { status: 429 });
  const c = conn("devnet");
  if ((await c.getBalance(to)) >= 5_000_000) return NextResponse.json({ ok: true, lamports: 0, note: "already funded" });
  const sponsor = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  try {
    const sig = await sendAndConfirmTransaction(c, new Transaction().add(SystemProgram.transfer({ fromPubkey: sponsor.publicKey, toPubkey: to, lamports: DRIP })), [sponsor], { commitment: "confirmed" });
    sent.push(now); return NextResponse.json({ ok: true, lamports: DRIP, signature: sig });
  } catch (e) { return NextResponse.json({ ok: false, error: String((e as Error).message).slice(0, 160) }, { status: 502 }); }
}
