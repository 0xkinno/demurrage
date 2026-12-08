import { NextRequest, NextResponse } from "next/server";
import { Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { conn } from "@/lib/server";

/**
 * "Try it free" gas sponsor. A throwaway devnet wallet pays the network fees and token account rent for a visitor's throwaway wallet,
 * so one tap works without a SOL faucet. Devnet only, one small drip per wallet, and a cap per hour.
 */
export const dynamic = "force-dynamic";
const DRIP = 20_000_000; // 0.02 SOL
const HOURLY_CAP = 60;
const MUSDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const TOKEN_DRIP = 50_000_000; // 50 mUSDC, only when the PREDICT faucet could not be reached
const sent: number[] = [];

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { wallet?: string } | null;
  let to: PublicKey;
  try { to = new PublicKey(body?.wallet ?? ""); } catch { return NextResponse.json({ ok: false, error: "That is not a valid wallet." }, { status: 400 }); }
  const raw = process.env.SPONSOR_KEYPAIR_JSON; if (!raw) return NextResponse.json({ ok: false, error: "The sponsor wallet is not configured." }, { status: 503 });
  const now = Date.now(); while (sent.length && now - sent[0] > 3_600_000) sent.shift();
  if (sent.length >= HOURLY_CAP) return NextResponse.json({ ok: false, error: "The free test SOL for this hour is used up. Try again later." }, { status: 429 });
  const c = conn("devnet");
  const sponsor = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  const ata = getAssociatedTokenAddressSync(MUSDC, to);
  const [bal, tokBal] = await Promise.all([c.getBalance(to), c.getTokenAccountBalance(ata).then((r) => Number(r.value.amount)).catch(() => 0)]);
  const needSol = bal < 5_000_000, needTok = tokBal < 20_000_000;
  if (!needSol && !needTok) return NextResponse.json({ ok: true, lamports: 0, note: "already funded" });
  try {
    const tx = new Transaction();
    if (needSol) tx.add(SystemProgram.transfer({ fromPubkey: sponsor.publicKey, toPubkey: to, lamports: DRIP }));
    if (needTok) tx.add(createAssociatedTokenAccountIdempotentInstruction(sponsor.publicKey, ata, to, MUSDC), createTransferCheckedInstruction(getAssociatedTokenAddressSync(MUSDC, sponsor.publicKey), MUSDC, ata, sponsor.publicKey, TOKEN_DRIP, 6));
    const sig = await sendAndConfirmTransaction(c, tx, [sponsor], { commitment: "confirmed" });
    sent.push(now); return NextResponse.json({ ok: true, lamports: needSol ? DRIP : 0, musdc: needTok ? TOKEN_DRIP / 1e6 : 0, signature: sig });
  } catch (e) { return NextResponse.json({ ok: false, error: String((e as Error).message).slice(0, 160) }, { status: 502 }); }
}
