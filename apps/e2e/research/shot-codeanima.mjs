import { chromium } from "playwright";
const BASE = process.env.CODEANIMA_URL ?? "http://web:5173";
const [route, steps, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) }, colorScheme: "dark" });
await p.goto(`${BASE}/${route}`);
if (route.includes("learn")) { await p.click("button:has-text('Next: predict')"); await p.locator(".option").first().click(); await p.click("button:has-text('Watch it run')"); }
await p.waitForSelector(".stage-wrap", { timeout: 90000 });
if (process.env.LENS === "memory") await p.click(".lens-switch button:has-text('Memory')");
for (let i = 0; i < Number(steps); i++) { await p.keyboard.press("ArrowRight"); await p.waitForTimeout(60); }
await p.waitForTimeout(1200);
await p.screenshot({ path: out });
await b.close();
