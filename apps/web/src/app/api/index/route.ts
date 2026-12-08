import { NextResponse } from "next/server";
import { readIndexes } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return NextResponse.json({ ok: true, source: "Jupiter custody accounts, mainnet, read directly", indexes: await readIndexes() }, { headers: { "cache-control": "no-store" } }); }
  catch (e) { return NextResponse.json({ ok: false, error: String((e as Error).message) }, { status: 502 }); }
}
