// Screenshot an example from the Examples menu at several steps.
// Usage: node research/shot-example.mjs <example-id> <out-prefix> <step> [<step> ...]
// Env: W, H (viewport), LENS=memory (switch to the Memory view), THEME=light, FULL=1 (the whole page), DPR=3 and CLIP="x,y,w,h" (a zoomed region).
import { chromium } from "playwright";
const BASE = process.env.CODEANIMA_URL ?? "http://web:5173";
const [id, prefix, ...steps] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
if (process.env.THEME === "light") await p.addInitScript(() => localStorage.setItem("codeanima-theme", "light"));
await p.goto(`${BASE}/#/play`);
await p.waitForSelector(".stage-wrap", { timeout: 90000 });
await p.selectOption('select[aria-label="Examples"]', id);
await p.click("button.run");
await p.waitForTimeout(1500);
if (process.env.LENS === "memory") await p.click(".lens-switch button:has-text('Memory')");
await p.keyboard.press("Home");
let at = 0;
for (const s of steps.map(Number)) {
  while (at < s) { await p.keyboard.press("ArrowRight"); await p.waitForTimeout(60); at++; }
  await p.waitForTimeout(1300);
  const clip = process.env.CLIP ? (([x, y, width, height]) => ({ x, y, width, height }))(process.env.CLIP.split(",").map(Number)) : undefined;
  await p.screenshot({ path: `${prefix}-${s}.png`, fullPage: process.env.FULL === "1", clip });
}
const total = await p.textContent(".step-count");
console.log("steps:", total, "beats:", await p.locator(".story-beat").count());
await b.close();
