// Usage (in the e2e container): node research/probe.mjs <url> <name>
// Open a reference site, take screenshots over time, and list the animation tech it uses.
import { chromium } from "playwright";
const [url, name] = process.argv.slice(2);
const OUT = "/repo/research/shots";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.log("goto:", e.message));
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/${name}-0.png` });
const info = await page.evaluate(() => {
  const scripts = [...document.scripts].map((s) => s.src).filter(Boolean);
  const anims = document.getAnimations().slice(0, 40).map((a) => ({
    name: a.animationName ?? a.constructor.name, target: a.effect?.target?.tagName + "." + (a.effect?.target?.className?.baseVal ?? a.effect?.target?.className ?? "").toString().slice(0, 60),
    dur: a.effect?.getTiming?.().duration, easing: a.effect?.getTiming?.().easing,
  }));
  return {
    title: document.title,
    canvas: document.querySelectorAll("canvas").length,
    svg: document.querySelectorAll("svg").length,
    svgPaths: document.querySelectorAll("svg path, svg line").length,
    motionAttrs: document.querySelectorAll("[style*='transform']").length,
    fonts: [...new Set([...document.querySelectorAll("body, h1, h2, p, code, pre")].map((e) => getComputedStyle(e).fontFamily))].slice(0, 6),
    globals: ["gsap", "anime", "THREE", "d3", "React", "__NEXT_DATA__", "Motion", "p5", "PIXI"].filter((g) => g in window),
    scripts: scripts.slice(0, 15),
    anims,
    links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((h) => h && !h.startsWith("http")).slice(0, 40),
    text: document.body.innerText.slice(0, 2500),
  };
});
console.log(JSON.stringify(info, null, 1));
// Scroll down the page and take shots, to see the sections and scroll-driven animation.
const h = await page.evaluate(() => document.documentElement.scrollHeight);
let i = 1;
for (let y = 900; y < Math.min(h, 9000) && i < 9; y += 900, i++) {
  await page.evaluate((yy) => window.scrollTo(0, yy), y);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}-${i}.png` });
}
console.log("height", h, "shots", i);
await browser.close();
