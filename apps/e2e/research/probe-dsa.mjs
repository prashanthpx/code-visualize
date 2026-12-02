import { chromium } from "playwright";
const OUT = "/repo/research/shots";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://dsaanimator.com/?home#playground", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(1500);
const widget = page.locator("text=Click any cell").locator("xpath=ancestor::*[contains(@class,'') ][3]");
await page.locator("text=Don’t take our word").scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, 330));
for (const tab of ["Binary Search", "Quick Sort", "BST Insert", "BFS"]) {
  await page.click(`text=${tab}`).catch((e) => console.log("tab", tab, e.message));
  await page.waitForTimeout(400);
  const slug = tab.replace(/\s/g, "").toLowerCase();
  for (let i = 0; i < 4; i++) {
    await page.screenshot({ path: `${OUT}/dsa-${slug}-${i}.png`, clip: { x: 150, y: 150, width: 1140, height: 830 } });
    await page.waitForTimeout(900);
  }
  const controls = await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.innerText || b.getAttribute("aria-label")).filter(Boolean).slice(0, 60));
  console.log(tab, "buttons:", JSON.stringify(controls.filter((c) => c.length < 30)));
  const tr = await page.evaluate(() => [...new Set(document.getAnimations().map((a) => `${a.transitionProperty ?? a.animationName} ${a.effect?.target?.className} ${a.effect?.getTiming().duration} ${a.effect?.getTiming().easing}`))].slice(0, 12));
  console.log(tr.join("\n"));
}
await browser.close();
