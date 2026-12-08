/**
 * Records the guided tour at 1920x1080 to docs/video/tour.webm.
 *   node scripts/record-tour.cjs [baseUrl]
 */
const { chromium } = require("playwright");
const fs = require("node:fs"), path = require("node:path");
const BASE = process.argv[2] || "https://demurrage-tau.vercel.app";
const OUT = path.resolve(__dirname, "../docs/video"); const TMP = path.join(OUT, "_tmp");
(async () => {
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: TMP, size: { width: 1920, height: 1080 } } });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/?tour=1&render=1`, { waitUntil: "networkidle" });
  await p.waitForSelector("body[data-tour-done='1']", { timeout: 180000 });
  await p.waitForTimeout(1200);
  const vid = p.video(); await ctx.close(); await b.close();
  fs.copyFileSync(await vid.path(), path.join(OUT, "tour.webm")); fs.rmSync(TMP, { recursive: true, force: true });
  console.log("wrote docs/video/tour.webm", (fs.statSync(path.join(OUT, "tour.webm")).size / 1e6).toFixed(1), "MB");
})();
