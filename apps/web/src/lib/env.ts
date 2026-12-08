import { PublicKey } from "@solana/web3.js";
export type Cluster = "mainnet" | "devnet";
export const DEMURRAGE_PROGRAM_ID = new PublicKey(process.env.NEXT_PUBLIC_DEMURRAGE_PROGRAM_ID ?? "Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC");
export const REHEARSAL_LABEL = "Rehearsal on devnet: index copied from mainnet.";
export const EXPLORER = (cluster: Cluster) => ({
  tx: (s: string) => `https://explorer.solana.com/tx/${s}${cluster === "devnet" ? "?cluster=devnet" : ""}`,
  addr: (a: string) => `https://explorer.solana.com/address/${a}${cluster === "devnet" ? "?cluster=devnet" : ""}`,
});
export const GITHUB_URL = process.env.NEXT_PUBLIC_GITHUB_URL ?? "https://github.com/0xkinno/demurrage";
export const SHORT_WINDOW_LABEL = "Short rehearsal window, bands set around the live rate.";
/** Windows of fifteen minutes or less are the tight rehearsal kind. */
export const isShortWindow = (w: { startTs: number; endTs: number }) => w.endTs - w.startTs <= 900;
