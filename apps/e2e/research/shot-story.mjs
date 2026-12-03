// Screenshots of the story on a lesson: the first scene, a middle scene, the last scene.
// Usage: node research/shot-story.mjs [lesson id]   (output: screenshots/story-*.png)
import { chromium } from "playwright";
const BASE = process.env.CODEANIMA_URL ?? "http://web:5173";
const id = process.argv[2] ?? "recursion";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) } });
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
await p.goto(`${BASE}/#/python/learn/${id}`);
await p.evaluate(() => localStorage.clear());
await p.reload();
await p.waitForSelector('.status[data-status="ready"]', { timeout: 90_000 });
await p.click('button:has-text("Next: predict")');
await p.locator(".option").first().click();
await p.click('button:has-text("Watch it run")');
await p.waitForSelector(".scene", { timeout: 20_000 });
await p.waitForTimeout(800);
await p.screenshot({ path: `screenshots/story-${id}-1.png` });
const n = await p.locator(".scene-bar li").count();
await p.locator(".scene-bar button").nth(Math.floor(n / 2) + 1).click();
await p.waitForTimeout(1200);
await p.screenshot({ path: `screenshots/story-${id}-mid.png` });
await p.keyboard.press("End");
await p.waitForTimeout(1200);
await p.screenshot({ path: `screenshots/story-${id}-end.png` });
console.log("scenes:", n, "page errors:", errors.length ? errors : "none");
await b.close();
