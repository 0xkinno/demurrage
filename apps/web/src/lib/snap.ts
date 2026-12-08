import "server-only";
import { conn } from "./server";
import { readSnapshot } from "./chain";
import type { Snap } from "@/components/WindowBits";

/** Devnet window snapshot for server rendering. Null when the chain is unreachable; the client then refreshes. */
export async function getSnap(): Promise<Snap | null> {
  try { return JSON.parse(JSON.stringify({ ok: true, cluster: "devnet", ...(await readSnapshot(conn("devnet"))) })) as Snap; }
  catch { return null; }
}
