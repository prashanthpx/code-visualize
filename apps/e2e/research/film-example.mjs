// A filmstrip of one step of an example: frames every <gap> ms after the step.
// Usage: node research/film-example.mjs <example-id> <out-prefix> <step> [frames] [gap-ms]
// Env: THEME=light, CLIP="x,y,w,h".
import { chromium } from "playwright";
const BASE = process.env.CODEANIMA_URL ?? "http://web:5173";
const [id, prefix, step, frames = "6", gap = "300"] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
if (process.env.THEME === "light") await p.addInitScript(() => localStorage.setItem("codeanima-theme", "light"));
await p.goto(`${BASE}/#/play`);
await p.waitForSelector(".stage-wrap", { timeout: 90000 });
await p.selectOption('select[aria-label="Examples"]', id);
await p.click("button.run");
await p.waitForTimeout(1500);
await p.keyboard.press("Home");
for (let i = 0; i < Number(step) - 1; i++) await p.keyboard.press("ArrowRight");
await p.waitForTimeout(1500);
await p.keyboard.press("ArrowRight");
const [x, y, width, height] = (process.env.CLIP ?? "590,160,830,560").split(",").map(Number);
for (let i = 0; i < Number(frames); i++) {
  await p.waitForTimeout(Number(gap));
  await p.screenshot({ path: `${prefix}-${i}.png`, clip: { x, y, width, height } });
}
await b.close();
