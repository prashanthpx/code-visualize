// Step through a lesson with the right-arrow key. For each step, take frames during the
// animation and list the running animations with the CSS properties that they change.
import { chromium } from "playwright";
const [url, name, stepsArg, keySel] = process.argv.slice(2);
const OUT = "/repo/research/shots";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.log("goto:", e.message));
await page.waitForTimeout(2000);
const steps = Number(stepsArg ?? 5);
for (let s = 2; s <= steps; s++) {
  if (keySel) await page.click(keySel).catch(() => page.keyboard.press("ArrowRight"));
  else await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(250);
  const anims = await page.evaluate(() =>
    document.getAnimations().slice(0, 25).map((a) => {
      const t = a.effect?.target;
      const kf = a.effect?.getKeyframes?.() ?? [];
      const props = [...new Set(kf.flatMap((k) => Object.keys(k).filter((p) => !["offset", "easing", "composite", "computedOffset"].includes(p))))];
      return `${a.animationName ?? a.transitionProperty ?? "waapi"} on ${t?.tagName?.toLowerCase()}.${String(t?.className?.baseVal ?? t?.className ?? "").slice(0, 40)} props=${props.join(",")} dur=${a.effect?.getTiming?.().duration} iter=${a.effect?.getTiming?.().iterations}`;
    }),
  );
  const smil = await page.evaluate(() => document.querySelectorAll("animate, animateMotion, animateTransform").length);
  const panel = await page.evaluate(() => document.querySelector("[class*=guide__title], h2")?.textContent);
  console.log(`--- step ${s}: ${panel} | smil=${smil}`);
  console.log([...new Set(anims)].join("\n"));
  await page.screenshot({ path: `${OUT}/${name}-s${s}a.png` });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}-s${s}b.png` });
}
await browser.close();
