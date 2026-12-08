/* Renders the generated number blocks in README.md and docs/PROOF.md from docs/FACTS.json. No number is typed by hand. */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
process.chdir(resolve(fileURLToPath(import.meta.url), "../.."));
const facts = JSON.parse(readFileSync("docs/FACTS.json", "utf8"));
const usd = (n: number) => (n / 1e6).toFixed(6);
const sweep: any[] = facts.fork?.sweep ?? [];
const bandsOk = sweep.filter((s) => s.claimedBaseUnits && s.claimedBaseUnits !== "0").length;
const lines: string[] = [];
if (facts.golden) lines.push(`- Live Jupiter positions checked against Jupiter's own fee: ${facts.golden.positions}. Largest difference: ${usd(facts.golden.maxAbsDiffMicroUsd)} USD.`);
lines.push(`- Mainnet fork sweep: ${bandsOk} of ${sweep.length} bands settled to the expected band and paid the winning side. Resolver keys used: ${facts.resolver_keys_fork}.`);
if (facts.fork?.txBytes?.settle) lines.push(`- Settle transaction: ${facts.fork.txBytes.settle.bytes} bytes, ${facts.fork.computeUnits.settle} compute units.`);
lines.push(`- Program size: ${facts.program.bytesSbfV3} bytes (SBF v3). Rent exempt minimum: ${(facts.program.rentExemptLamportsApprox / 1e9).toFixed(3)} SOL. A four-band window costs ${(facts.program.rentPerFourBandWindowLamports / 1e9).toFixed(3)} SOL.`);
if (facts.indexRecorder) lines.push(`- Jupiter index recorder: ${facts.indexRecorder.readings} readings, ${facts.indexRecorder.updatesObserved} distinct updates, gaps ${facts.indexRecorder.gapSeconds.min} to ${facts.indexRecorder.gapSeconds.max} seconds (median ${facts.indexRecorder.gapSeconds.median}).`);
const d = facts.devnet;
if (d?.deployed === true) {
  lines.push(`- Devnet program ${facts.program.id}: ${d.windows} windows opened, ${d.settlements_total} settled, ${d.settlements_recomputed_match} of ${d.settlements_total} recomputed from raw index bytes and matching. Non-PDA resolver authorities: ${d.resolver_keys}. Rehearsal: index copied from mainnet.`);
}
lines.push(`- Commits: ${facts.build.commits}, authors: ${facts.build.authors.join(", ")}.`);
const block = `<!-- facts:start -->\n${lines.join("\n")}\n<!-- facts:end -->`;
for (const f of ["README.md", "docs/PROOF.md"]) {
  const s = readFileSync(f, "utf8");
  const out = s.replace(/<!-- facts:start -->[\s\S]*?<!-- facts:end -->/, block);
  if (out !== s) writeFileSync(f, out);
}
console.log(block);
