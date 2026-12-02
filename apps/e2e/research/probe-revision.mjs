// Study the transitions of dsaanimator's revision player: frames + running animations.
import { chromium } from "playwright";
const OUT = "/repo/research/shots";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://dsaanimator.com/dsa-revision/41-first-missing-positive", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(2000);
await page.click("text=Dry run").catch((e) => console.log("dry", e.message));
await page.waitForTimeout(300);
const stage = await page.evaluate(() => {
  const h = [...document.querySelectorAll("*")].find((e) => e.textContent?.trim() === "First Missing Positive" && e.tagName !== "TITLE");
  let el = h; for (let i = 0; i < 3 && el; i++) el = el.parentElement;
  const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, tag: el.tagName, cls: el.className };
});
console.log("stage", JSON.stringify(stage));
const seen = new Map();
const t0 = Date.now();
for (let i = 0; i < 70; i++) {
  if (i % 2 === 0 && i < 40) await page.screenshot({ path: `${OUT}/rev-${String(i).padStart(2, "0")}.png`, clip: { x: 300, y: 380, width: 900, height: 560 } });
  const anims = await page.evaluate(() => document.getAnimations().map((a) => {
    const t = a.effect?.getTiming?.() ?? {}; const tg = a.effect?.target;
    const kf = a.effect?.getKeyframes?.().map((k) => Object.keys(k).filter((x) => !["offset", "computedOffset", "easing", "composite"].includes(x)).join("+")).join(",");
    return `${a.constructor.name} ${a.transitionProperty ?? a.animationName ?? ""} [${kf}] on <${tg?.tagName} ${String(tg?.className?.baseVal ?? tg?.className ?? "").slice(0, 60)}> dur=${t.duration} ease=${t.easing} delay=${t.delay}`;
  }));
  for (const a of anims) if (!seen.has(a)) seen.set(a, Date.now() - t0);
  await page.waitForTimeout(120);
}
for (const [a, t] of seen) console.log(t, a);
// Static styles of the cells and the caption.
const styles = await page.evaluate(() => {
  const pick = (el) => { const s = getComputedStyle(el); return { tag: el.tagName, cls: String(el.className).slice(0, 80), text: el.textContent.trim().slice(0, 30), font: s.font, radius: s.borderRadius, border: s.border, bg: s.backgroundColor, bgi: s.backgroundImage.slice(0, 120), shadow: s.boxShadow.slice(0, 120), transition: s.transition.slice(0, 160), w: el.getBoundingClientRect().width }; };
  const out = [];
  for (const el of document.querySelectorAll("*")) {
    const t = el.textContent.trim();
    if (el.children.length === 0 && /^(-?\d|i▾|i)$/.test(t)) out.push(pick(el.parentElement), pick(el));
    if (el.children.length === 0 && /^Now scan|^index \d/.test(t)) out.push(pick(el), pick(el.parentElement));
  }
  return out.slice(0, 24);
});
console.log(JSON.stringify(styles, null, 1));
await browser.close();
