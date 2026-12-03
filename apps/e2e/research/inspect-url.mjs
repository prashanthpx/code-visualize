// Look closely at a page: a zoomed screenshot of a region, the SVG source of the page,
// and a filmstrip of its motion.
// Usage: node research/inspect-url.mjs <url> <out-prefix>
// Env: DARK=1 (data-theme="dark"), CLIP="x,y,w,h" (the zoomed region, in CSS px).
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const [url, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 });
await p.goto(url, { waitUntil: "networkidle", timeout: 60000 });
if (process.env.DARK === "1") await p.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
await p.waitForTimeout(3500);
const [x, y, width, height] = (process.env.CLIP ?? "560,250,520,300").split(",").map(Number);
await p.screenshot({ path: `${out}-zoom.png`, clip: { x, y, width, height } });
// The SVG (or canvas) elements of the page, the biggest first.
const svgs = await p.evaluate(() =>
  [...document.querySelectorAll("svg, canvas")]
    .map((e) => ({ tag: e.tagName, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, cls: e.getAttribute("class"), html: e.outerHTML }))
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .slice(0, 3),
);
for (const [i, s] of svgs.entries()) {
  console.log(`#${i} <${s.tag}> ${Math.round(s.w)}x${Math.round(s.h)} class=${s.cls} length=${s.html.length}`);
  writeFileSync(`${out}-svg${i}.html`, s.html);
}
// The CSS rules that animate things (keyframes and transitions).
const motion = await p.evaluate(() =>
  [...document.styleSheets]
    .flatMap((sh) => {
      try {
        return [...sh.cssRules];
      } catch {
        return [];
      }
    })
    .map((r) => r.cssText)
    .filter((t) => /@keyframes|animation:|transition:|offset-path|filter:|drop-shadow|gradient/.test(t))
    .slice(0, 160)
    .join("\n"),
);
writeFileSync(`${out}-motion.css`, motion);
// A filmstrip: six frames, 250 ms apart.
for (let i = 0; i < 6; i++) {
  await p.screenshot({ path: `${out}-film${i}.png`, clip: { x: 270, y: 210, width: 840, height: 540 }, scale: "css" });
  await p.waitForTimeout(250);
}
await b.close();
