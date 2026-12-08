/** One-time: init config in IndexMirror mode, fund the authority PDA, write the first mirror reading. Devnet only. */
import { SystemProgram, PublicKey } from "@solana/web3.js";
import { CUSTODIES } from "@demurrage/jupiter";
import { devnet, dem, keypair, send, recordMirror, MODE_MIRROR } from "./lib.js";

const c = devnet(); const admin = keypair("DEPLOYER"); const rec = keypair("RECORDER");
const allow = (["SOL", "ETH", "BTC", "USDC", "USDT"] as const).map((s) => CUSTODIES[s]);
if (!(await c.getAccountInfo(dem.pdas.config()))) {
  console.log("init_config", await send(c, [dem.initConfig(admin.publicKey, MODE_MIRROR, rec.publicKey, allow)], [admin]));
}
const auth = dem.pdas.authority();
const bal = await c.getBalance(auth);
const want = 1_000_000_000; // 1 SOL covers six four-band windows
if (bal < want) console.log("fund_authority", await send(c, [dem.fundAuthority(admin.publicKey, want - bal)], [admin]));
// the recorder pays mirror rent and fees
if ((await c.getBalance(rec.publicKey)) < 50_000_000) await send(c, [SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: rec.publicKey, lamports: 100_000_000 })], [admin]);
const crank = keypair("CRANK");
if ((await c.getBalance(crank.publicKey)) < 50_000_000) await send(c, [SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: crank.publicKey, lamports: 100_000_000 })], [admin]);
const { sig, snap } = await recordMirror(rec);
console.log("mirror", sig, "source slot", snap.sourceSlot.toString());
