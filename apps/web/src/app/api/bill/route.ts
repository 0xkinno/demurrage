import { NextRequest, NextResponse } from "next/server";
import { computeBill, BillError } from "@/lib/billServer";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address")?.trim() ?? "";
  try { return NextResponse.json(await computeBill(address), { headers: { "cache-control": "no-store" } }); }
  catch (e) { const s = e instanceof BillError ? e.status : 502; return NextResponse.json({ ok: false, error: String((e as Error).message) }, { status: s }); }
}
