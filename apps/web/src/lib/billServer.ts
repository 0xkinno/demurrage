import "server-only";
import { PublicKey } from "@solana/web3.js";
import { decodePosition, symbolOf } from "@demurrage/jupiter";
import { billUsd } from "@demurrage/core";
import { conn, readIndexes } from "./server";
import { creepSeries, liqPrice } from "./bill";

const JUP_API = "https://perps-api.jup.ag/v1/positions";


export class BillError extends Error { constructor(m: string, public status = 502) { super(m); } }
export async function computeBill(address: string) {
  try { new PublicKey(address); } catch { throw new BillError("That is not a valid Solana address.", 400); }
  try {
    const [api, indexes] = await Promise.all([
      fetch(`${JUP_API}?walletAddress=${address}`, { cache: "no-store", headers: { "user-agent": "demurrage" } }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Jupiter positions API ${r.status}`)))),
      readIndexes(),
    ]);
    const list: any[] = api.dataList ?? [];
    const keys = list.map((p) => new PublicKey(p.positionPubkey));
    const accts = keys.length ? await conn("mainnet").getMultipleAccountsInfo(keys) : [];
    const positions = list.flatMap((p, i) => {
      const raw = accts[i]?.data; const dec = raw ? decodePosition(raw) : null; if (!dec) return [];
      const sym = symbolOf(dec.collateralCustody); const idx = indexes.find((x) => x.symbol === sym); if (!idx) return [];
      const iNow = BigInt(idx.indexNow);
      const ours = billUsd(dec.sizeUsd, dec.cumulativeInterestSnapshot, iNow);
      const theirs = Number(p.borrowFees) / 1e6;
      const closeFee = Number(p.closeFees) / 1e6;
      const hourlyUsd = dec.sizeUsd * (idx.hourlyBps / 10_000);
      const entry = Number(p.entryPrice); const jupLiq = Number(p.liquidationPrice);
      const ownLiq = liqPrice({ side: dec.side, entry, size: dec.sizeUsd, collateral: dec.collateralUsd, closeFee, borrowFee: ours });
      return [{
        position: p.positionPubkey as string, market: p.marketMint === "So11111111111111111111111111111111111111112" ? "SOL" : p.marketMint === "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs" ? "ETH" : "BTC",
        side: dec.side, sizeUsd: dec.sizeUsd, collateralUsd: dec.collateralUsd, leverage: Number(p.leverage), entry, mark: Number(p.markPrice),
        collateralCustody: sym, snapshot: dec.cumulativeInterestSnapshot.toString(), indexNow: idx.indexNow,
        borrowFeeUsd: { ours, jupiter: theirs, diff: ours - theirs }, annualBps: idx.annualBps, hourlyBps: idx.hourlyBps, hourlyUsd,
        projected: { h24: hourlyUsd * 24, d7: hourlyUsd * 168 }, liquidation: { jupiter: jupLiq, estimate: ownLiq },
        creep: creepSeries({ side: dec.side, entry, size: dec.sizeUsd, collateral: dec.collateralUsd, closeFee, borrowFeeNow: ours, hourlyBps: idx.hourlyBps }),
        openedAt: dec.openTime,
      }];
    });
    return { ok: true as const, address, count: positions.length, positions, source: "Jupiter position accounts decoded from raw bytes, custody index read from chain", fetchedAt: Math.floor(Date.now() / 1000) };
  } catch (e) { throw new BillError(String((e as Error).message)); }
}
