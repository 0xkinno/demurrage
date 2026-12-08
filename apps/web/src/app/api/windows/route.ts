import { NextResponse } from "next/server";
import { conn } from "@/lib/server";
import { readSnapshot } from "@/lib/chain";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return NextResponse.json({ ok: true, cluster: "devnet", ...(await readSnapshot(conn("devnet"))) }, { headers: { "cache-control": "no-store" } }); }
  catch (e) { return NextResponse.json({ ok: false, error: String((e as Error).message) }, { status: 502 }); }
}
