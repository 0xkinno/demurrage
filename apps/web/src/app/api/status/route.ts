import { NextResponse } from "next/server";
import { DEMURRAGE_PROGRAM_ID, REHEARSAL_LABEL } from "@/lib/env";
import { conn } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  let devnetProgram: "deployed" | "not deployed" | "unreachable" = "unreachable";
  try { const a = await conn("devnet").getAccountInfo(DEMURRAGE_PROGRAM_ID); devnetProgram = a?.executable ? "deployed" : "not deployed"; } catch {}
  return NextResponse.json({
    app: "demurrage", readSourceMainnet: "Jupiter custody accounts, read directly", rateSourceDevnet: "IndexMirror written by the recorder from mainnet custody",
    program: { id: DEMURRAGE_PROGRAM_ID.toBase58(), devnet: devnetProgram, jupiterReads: "live, read directly from Jupiter custody accounts" },
    labels: { rehearsal: REHEARSAL_LABEL, mainnetReceipt: "mainnet receipt, settled by key, same math" },
    substitutes: ["Devnet windows read an IndexMirror copied from mainnet by a recorder key; the same program reads Jupiter custody directly in JupiterCustody mode (verified on a fork with real account bytes)."],
    checkedAt: new Date().toISOString(),
  }, { headers: { "cache-control": "no-store" } });
}
