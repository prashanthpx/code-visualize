// Screenshot any URL, and print the fonts and main colors that the page uses.
// Usage: node research/shot-url.mjs <url> <out.png> [wait-ms]
// Env: W, H (viewport), DARK=1 (prefers-color-scheme: dark).
import { chromium } from "playwright";
const [url, out, wait] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({
  viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) },
  colorScheme: process.env.DARK === "1" ? "dark" : "light",
});
await p.goto(url, { waitUntil: "networkidle", timeout: 60000 });
if (process.env.DARK === "1") await p.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
await p.waitForTimeout(Number(wait ?? 2500));
await p.screenshot({ path: out });
const info = await p.evaluate(() => {
  const count = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  const fonts = new Map();
  const colors = new Map();
  const fills = new Map();
  for (const el of document.querySelectorAll("*")) {
    const s = getComputedStyle(el);
    if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) count(fonts, `${s.fontFamily} | ${s.fontWeight} ${s.fontSize}`);
    if (s.backgroundColor !== "rgba(0, 0, 0, 0)") count(colors, `bg ${s.backgroundColor}`);
    if (s.color) count(colors, `fg ${s.color}`);
    if (s.borderTopWidth !== "0px" && s.borderTopStyle !== "none") count(colors, `border ${s.borderTopColor}`);
    if (el instanceof SVGElement) {
      const f = el.getAttribute("fill") ?? s.fill;
      const st = el.getAttribute("stroke") ?? s.stroke;
      if (f && f !== "none") count(fills, `fill ${f}`);
      if (st && st !== "none") count(fills, `stroke ${st}`);
    }
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
  const root = getComputedStyle(document.documentElement);
  const vars = [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch { return []; } })
    .filter((r) => r.selectorText && /:root|\.dark|html/.test(r.selectorText)).map((r) => r.cssText.slice(0, 1500));
  return { fonts: top(fonts, 12), colors: top(colors, 25), svg: top(fills, 30), vars: vars.slice(0, 6), bodyBg: getComputedStyle(document.body).backgroundColor, html: document.documentElement.className };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
