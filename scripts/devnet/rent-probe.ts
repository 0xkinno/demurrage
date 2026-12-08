/** Measures what one plain pm-AMM market costs in lamports (rent plus fees) on devnet, with a throwaway wallet. */
import { Keypair, SystemProgram, PublicKey } from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { devnet, keypair, send, sdk, DEVNET_MUSDC, PM_AMM_PROGRAM } from "./lib.js";
const c = devnet(); const dep = keypair("DEPLOYER"); const w = Keypair.generate();
await send(c, [SystemProgram.transfer({ fromPubkey: dep.publicKey, toPubkey: w.publicKey, lamports: 300_000_000 })], [dep]);
const prov = new AnchorProvider(c, { publicKey: w.publicKey, signTransaction: async (t: any) => { t.partialSign ? t.partialSign(w) : t.sign([w]); return t; }, signAllTransactions: async (ts: any[]) => ts.map((t) => { t.partialSign ? t.partialSign(w) : t.sign([w]); return t; }) } as any, { commitment: "confirmed" });
const pmc = sdk.PmAmmClient.fromProvider(prov, PM_AMM_PROGRAM, DEVNET_MUSDC);
const before = await c.getBalance(w.publicKey);
const r = await pmc.send.createMarket({ name: "probe", durationSecs: 300 });
const after = await c.getBalance(w.publicKey);
console.log(JSON.stringify({ lamports: before - after, sol: (before - after) / 1e9, market: r.marketPda, sig: r.signature }));
