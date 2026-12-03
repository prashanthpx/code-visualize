// Filmstrip of codeanima's step motion: for each step forward, frames at fixed times.
// Usage (e2e container): node research/filmstrip.mjs <name> <steps-to-skip> <steps-to-film> <code-file>
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const [name, skipArg, filmArg, codeFile] = process.argv.slice(2);
const BASE = process.env.CODEANIMA_URL ?? "http://web:5173";
const OUT = "/repo/apps/e2e/screenshots";
const code = readFileSync(codeFile, "utf8");
const b64 = Buffer.from(code).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const TIMES = [80, 240, 420, 1000];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}/#/play?code=${b64}`);
await page.waitForSelector(".frame", { timeout: 90_000 });
await page.evaluate(() => (document.querySelector('input[type=checkbox]').checked ? null : null));
for (let i = 0; i < Number(skipArg); i++) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(80);
}
await page.waitForTimeout(1000);
const rows = [];
for (let s = 0; s < Number(filmArg); s++) {
  await page.keyboard.press("ArrowRight");
  const t0 = Date.now();
  const shots = [];
  for (const t of TIMES) {
    const wait = t - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    const right = await page.locator("section.right").boundingBox();
    const buf = await page.screenshot({ clip: { x: right.x, y: right.y, width: right.width, height: right.height } });
    shots.push(buf.toString("base64"));
  }
  const cap = await page.textContent(".caption-line");
  const changes = await page.locator(".changes").textContent().catch(() => "");
  rows.push({ shots, cap, changes, step: await page.textContent(".step-count") });
}
const html = `<body style="margin:0;font:13px sans-serif;background:#fff">${rows
  .map(
    (r) => `<div style="padding:6px 8px;border-bottom:2px solid #333"><div><b>${r.step}</b> — ${r.cap}</div><div style="color:#555">${r.changes}</div>
      <div style="display:flex;gap:4px">${r.shots.map((s, i) => `<div><div>${TIMES[i]} ms</div><img style="width:420px" src="data:image/png;base64,${s}"></div>`).join("")}</div></div>`,
  )
  .join("")}</body>`;
const strip = await browser.newPage({ viewport: { width: 1720, height: 400 } });
await strip.setContent(html);
await strip.screenshot({ path: `${OUT}/film-${name}.png`, fullPage: true });
console.log("errors:", errors.length ? errors : "none");
await browser.close();
