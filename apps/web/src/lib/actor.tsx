"use client";
import { Buffer } from "buffer";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction, ComputeBudgetProgram, type Commitment } from "@solana/web3.js";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import type { Cluster } from "./env";

if (typeof globalThis !== "undefined" && !(globalThis as any).Buffer) (globalThis as any).Buffer = Buffer;

const BURNER_KEY = "demurrage-test-wallet";
const FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";

export function rpcConnection(cluster: Cluster, commitment: Commitment = "confirmed") {
  const origin = typeof window === "undefined" ? "http://localhost:3100" : window.location.origin;
  return new Connection(`${origin}/api/rpc/${cluster}`, { commitment, disableRetryOnRateLimit: true });
}

interface NetworkCtx { cluster: Cluster; setCluster: (c: Cluster) => void }
const NetCtx = createContext<NetworkCtx>({ cluster: "devnet", setCluster: () => {} });
export const useNetwork = () => useContext(NetCtx);

export interface Actor {
  publicKey: PublicKey | null;
  kind: "wallet" | "test" | null;
  connecting: boolean;
  signTransaction: ((tx: Transaction) => Promise<Transaction>) | null;
  disconnect: () => Promise<void> | void;
  openPicker: () => void;
  testWalletSecret: string | null;
  useTestWallet: () => void;
  faucet: () => Promise<string>;
}
const ActorCtx = createContext<Actor | null>(null);
export const useActor = () => { const a = useContext(ActorCtx); if (!a) throw new Error("ActorProvider missing"); return a; };

function ActorInner({ children, openPicker }: { children: ReactNode; openPicker: () => void }) {
  const w = useWallet();
  const [burner, setBurner] = useState<Keypair | null>(null);
  useEffect(() => {
    try { const s = localStorage.getItem(BURNER_KEY); if (s && localStorage.getItem(BURNER_KEY + ":active") === "1") setBurner(Keypair.fromSecretKey(bs58.decode(s))); } catch {}
  }, []);
  const useTestWallet = useCallback(() => {
    let kp: Keypair;
    const s = localStorage.getItem(BURNER_KEY);
    try { kp = s ? Keypair.fromSecretKey(bs58.decode(s)) : Keypair.generate(); } catch { kp = Keypair.generate(); }
    localStorage.setItem(BURNER_KEY, bs58.encode(kp.secretKey)); localStorage.setItem(BURNER_KEY + ":active", "1"); setBurner(kp);
  }, []);
  const actor = useMemo<Actor>(() => {
    if (burner) return {
      publicKey: burner.publicKey, kind: "test", connecting: false, openPicker,
      signTransaction: async (tx) => { tx.partialSign(burner); return tx; },
      disconnect: () => { localStorage.setItem(BURNER_KEY + ":active", "0"); setBurner(null); },
      testWalletSecret: bs58.encode(burner.secretKey), useTestWallet,
      faucet: async () => {
        const w = burner.publicKey.toBase58();
        const sp = await fetch("/api/sponsor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: w }) }).then((r) => r.json()).catch(() => null) as { ok?: boolean; musdc?: number } | null;
        try {
          const r = await fetch(FAUCET, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: w, role: "player" }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? `faucet ${r.status}`);
          return `${j.amount} mUSDC${j.sol ? ` and ${j.sol} SOL` : ""}`;
        } catch (e) { if (sp?.ok) return sp.musdc ? `${sp.musdc} mUSDC and test SOL` : "test wallet already funded"; throw e; }
      },
    };
    return {
      publicKey: w.publicKey, kind: w.publicKey ? "wallet" : null, connecting: w.connecting, openPicker,
      signTransaction: w.signTransaction ? async (tx) => w.signTransaction!(tx) : null,
      disconnect: () => w.disconnect(), testWalletSecret: null, useTestWallet,
      faucet: async () => { if (!w.publicKey) throw new Error("Connect first"); const r = await fetch(FAUCET, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: w.publicKey.toBase58(), role: "player" }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? `faucet ${r.status}`); return `${j.amount} mUSDC`; },
    };
  }, [burner, w.publicKey, w.connecting, w.signTransaction, w.disconnect, openPicker, useTestWallet]);
  return <ActorCtx.Provider value={actor}>{children}</ActorCtx.Provider>;
}

export const PickerCtx = createContext<{ open: boolean; setOpen: (b: boolean) => void }>({ open: false, setOpen: () => {} });

export function Providers({ children }: { children: ReactNode }) {
  const [cluster, setClusterState] = useState<Cluster>("devnet");
  const [open, setOpen] = useState(false);
  useEffect(() => { const s = localStorage.getItem("demurrage-cluster"); if (s === "mainnet" || s === "devnet") setClusterState(s); }, []);
  const setCluster = (c: Cluster) => { setClusterState(c); localStorage.setItem("demurrage-cluster", c); };
  const endpoint = typeof window === "undefined" ? "http://localhost:3100/api/rpc/devnet" : `${window.location.origin}/api/rpc/devnet`;
  return (
    <NetCtx.Provider value={{ cluster, setCluster }}>
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={[]} autoConnect>
          <PickerCtx.Provider value={{ open, setOpen }}>
            <ActorInner openPicker={() => setOpen(true)}>{children}</ActorInner>
          </PickerCtx.Provider>
        </WalletProvider>
      </ConnectionProvider>
    </NetCtx.Provider>
  );
}

/** Simulate, size compute (1.5x used + 50k), sign with the actor, send, confirm. */
export async function sendIxs(actor: Actor, ixs: TransactionInstruction[], onStatus?: (s: string) => void): Promise<string> {
  if (!actor.publicKey || !actor.signTransaction) throw new Error("Connect a wallet first");
  const c = rpcConnection("devnet");
  const { blockhash, lastValidBlockHeight } = await c.getLatestBlockhash("confirmed");
  const build = (units: number) => { const tx = new Transaction({ feePayer: actor.publicKey!, blockhash, lastValidBlockHeight }); tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units }), ...ixs); return tx; };
  onStatus?.("Simulating");
  const sim = await c.simulateTransaction(build(1_400_000));
  if (sim.value.err) {
    const logs = sim.value.logs ?? []; const m = logs.join("\n").match(/Error Code: (\w+)\. Error Number: \d+\. Error Message: ([^\n]+)/);
    throw new Error(m ? `${m[1]}: ${m[2]}` : `Simulation failed: ${JSON.stringify(sim.value.err)}`);
  }
  const units = Math.min(1_400_000, Math.ceil((sim.value.unitsConsumed ?? 200_000) * 1.5) + 50_000);
  onStatus?.("Waiting for your signature");
  const signed = await actor.signTransaction(build(units));
  onStatus?.("Sending");
  const sig = await c.sendRawTransaction(signed.serialize(), { skipPreflight: true });
  // The RPC proxy is HTTP only, so confirm by polling signature status instead of a websocket subscription.
  for (;;) {
    const st = (await c.getSignatureStatuses([sig])).value[0];
    if (st?.err) throw new Error(`Transaction failed: ${JSON.stringify(st.err)}`);
    if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) return sig;
    if ((await c.getBlockHeight("confirmed")) > lastValidBlockHeight) {
      const last = (await c.getSignatureStatuses([sig], { searchTransactionHistory: true })).value[0];
      if (last && !last.err) return sig;
      throw new Error(`Signature ${sig} has expired: block height exceeded.`);
    }
    await new Promise((r) => setTimeout(r, 900));
  }
}
