// Reference screenshots of an outside site, for design study only. Not part of the tests.
// Usage: node research/shot-ref.mjs <url> <name> [more url name pairs]
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
for (let i = 0; i < args.length; i += 2) {
  const [url, name] = [args[i], args[i + 1]];
  await p.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `screenshots/ref-${name}.png` });
  await p.screenshot({ path: `screenshots/ref-${name}-full.png`, fullPage: true });
  writeFileSync(`screenshots/ref-${name}.txt`, await p.evaluate(() => document.body.innerText));
  const nav = await p.evaluate(() => {
    const el = document.querySelector("nav, aside");
    return el ? el.outerHTML.slice(0, 6000) : "no nav";
  });
  writeFileSync(`screenshots/ref-${name}-nav.html`, nav);
  console.log(name, "ok", await p.title());
}
await b.close();
