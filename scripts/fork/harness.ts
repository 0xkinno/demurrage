import { LiteSVM, Clock, FailedTransactionMetadata } from "litesvm";
import { Keypair, PublicKey, Transaction, TransactionInstruction, ComputeBudgetProgram, SystemProgram, Connection } from "@solana/web3.js";
import { AccountLayout, MintLayout, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction } from "@solana/spl-token";
import { createRequire } from "node:module";
import type { PmAmmClient as PmAmmClientT } from "@pm-amm/sdk";
const { PmAmmClient, PROTOCOL_DAO } = createRequire(import.meta.url)("@pm-amm/sdk") as typeof import("@pm-amm/sdk");
import { DemurrageClient, PM_AMM_PROGRAM, METAPLEX_PROGRAM, MAINNET_USDC, decodeWindow } from "@demurrage/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "../..");
export const DEM_SO = resolve(ROOT, "target/deploy-v0/demurrage.so");
export const PROGRAM_KEY = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(resolve(ROOT, "keys/demurrage-program.json"), "utf8"))));
export const JUP = new PublicKey("PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu");
export const custodies = JSON.parse(readFileSync(resolve(ROOT, "fixtures/accounts/custodies.json"), "utf8")) as Record<string, { pubkey: string; owner: string; lamports: number; data: string; slot: number }>;

export interface SendResult { ok: boolean; sig: string; cu: number; logs: string[]; errName: string | null; size: number; signers: string[] }

export class Fork {
  svm = new LiteSVM();
  dem = new DemurrageClient(PROGRAM_KEY.publicKey);
  pm: PmAmmClientT;
  mint = MAINNET_USDC;
  now = Math.floor(Date.now() / 1000);
  constructor() {
    this.svm.addProgramFromFile(PM_AMM_PROGRAM, resolve(ROOT, "fixtures/programs/pm_amm.so"));
    this.svm.addProgramFromFile(METAPLEX_PROGRAM, resolve(ROOT, "fixtures/programs/mpl_token_metadata.so"));
    this.svm.addProgramFromFile(PROGRAM_KEY.publicKey, DEM_SO);
    this.pm = PmAmmClient.readOnly(new Connection("http://127.0.0.1:1"), PM_AMM_PROGRAM, this.mint);
    this.setClock(this.now);
    this.setMint();
  }
  setClock(unix: number) {
    const c = this.svm.getClock();
    this.svm.setClock(new Clock(c.slot + 1n, BigInt(unix), c.epoch, c.leaderScheduleEpoch, BigInt(unix)));
    this.now = unix;
  }
  warp(seconds: number) { this.setClock(this.now + seconds); }
  setMint() {
    const data = Buffer.alloc(MintLayout.span);
    MintLayout.encode({ mintAuthorityOption: 0, mintAuthority: PublicKey.default, supply: 10n ** 15n, decimals: 6, isInitialized: true, freezeAuthorityOption: 0, freezeAuthority: PublicKey.default }, data);
    this.svm.setAccount(this.mint, { lamports: 1_461_600, data, owner: TOKEN_PROGRAM_ID, executable: false });
  }
  setToken(owner: PublicKey, mint: PublicKey, amount: bigint, allowOff = true) {
    const ata = getAssociatedTokenAddressSync(mint, owner, allowOff);
    const data = Buffer.alloc(AccountLayout.span);
    AccountLayout.encode({ mint, owner, amount, delegateOption: 0, delegate: PublicKey.default, state: 1, isNativeOption: 0, isNative: 0n, delegatedAmount: 0n, closeAuthorityOption: 0, closeAuthority: PublicKey.default }, data);
    this.svm.setAccount(ata, { lamports: 2_039_280, data, owner: TOKEN_PROGRAM_ID, executable: false });
    return ata;
  }
  tokenBalance(owner: PublicKey, mint: PublicKey): bigint {
    const a = this.svm.getAccount(getAssociatedTokenAddressSync(mint, owner, true));
    return a ? AccountLayout.decode(Buffer.from(a.data)).amount : 0n;
  }
  setAccountRaw(pubkey: PublicKey, owner: PublicKey, data: Uint8Array, lamports = 10_000_000) {
    this.svm.setAccount(pubkey, { lamports, data: Buffer.from(data), owner, executable: false });
  }
  loadCustody(sym: "SOL" | "USDC") {
    const c = custodies[sym];
    this.setAccountRaw(new PublicKey(c.pubkey), new PublicKey(c.owner), Buffer.from(c.data, "base64"), c.lamports);
    return new PublicKey(c.pubkey);
  }
  custodyBytes(key: PublicKey) { return Buffer.from(this.svm.getAccount(key)!.data); }
  fund(kp: Keypair, sol = 100) { this.svm.airdrop(kp.publicKey, BigInt(sol) * 1_000_000_000n); }

  send(ixs: TransactionInstruction[], signers: Keypair[], cu = 1_400_000): SendResult {
    this.svm.expireBlockhash();
    const tx = new Transaction();
    tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: cu }), ...ixs);
    tx.recentBlockhash = this.svm.latestBlockhash();
    tx.feePayer = signers[0].publicKey;
    tx.sign(...signers);
    const size = tx.serialize().length;
    const res = this.svm.sendTransaction(tx);
    if (res instanceof FailedTransactionMetadata) {
      const logs = res.meta().logs();
      const m = logs.join("\n").match(/Error Code: (\w+)/);
      return { ok: false, sig: "", cu: Number(res.meta().computeUnitsConsumed()), logs, errName: m ? m[1] : String(res.err()), size, signers: signers.map((k) => k.publicKey.toBase58()) };
    }
    return { ok: true, sig: Buffer.from(res.signature()).toString("hex").slice(0, 16), cu: Number(res.computeUnitsConsumed()), logs: res.logs(), errName: null, size, signers: signers.map((k) => k.publicKey.toBase58()) };
  }
  window(id: number) { return decodeWindow(Buffer.from(this.svm.getAccount(this.dem.pdas.window(id))!.data)); }
  ata(mint: PublicKey, owner: PublicKey) { return getAssociatedTokenAddressSync(mint, owner, true); }
  ataIx(payer: PublicKey, mint: PublicKey, owner: PublicKey) { return createAssociatedTokenAccountIdempotentInstruction(payer, this.ata(mint, owner), owner, mint); }
}
export { SystemProgram, PROTOCOL_DAO };
