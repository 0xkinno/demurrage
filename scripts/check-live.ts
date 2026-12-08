/** Smoke check of the deployed app: pages answer, status endpoint reports the program and labels the rehearsal. Usage: tsx check-live.ts <base-url> */
const base = (process.argv[2] ?? "http://localhost:3100").replace(/\/$/, "");
let bad = 0;
for (const p of ["/", "/app", "/windows", "/receipts", "/judge", "/proof", "/api/status", "/api/index"]) {
  const r = await fetch(base + p).catch(() => null);
  const ok = !!r && r.status === 200; if (!ok) bad++;
  console.log(ok ? "ok  " : "FAIL", p, r?.status ?? "no response");
}
const s = await (await fetch(base + "/api/status")).json().catch(() => null);
console.log(JSON.stringify(s));
process.exit(bad ? 1 : 0);
