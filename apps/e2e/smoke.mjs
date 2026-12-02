// Browser smoke test: open pyni, wait for Pyodide, run examples, check the view.
// Runs in the Playwright container: make e2e
import { chromium } from "playwright";

const BASE = process.env.PYNI_URL ?? "http://web:5173";
const OUT = process.env.SHOT_DIR ?? "/repo/apps/e2e/screenshots";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failed += 1;
};

const t0 = Date.now();
await page.goto(`${BASE}/#/play`);
await page.waitForSelector('.status[data-status="ready"]', { timeout: 90_000 });
check(true, `Python loaded in ${Date.now() - t0} ms: ${await page.textContent(".status")}`);
await page.waitForSelector(".frame", { timeout: 20_000 });

// Aliasing example: steps are 0 = start, 1 = before line 1, 2 = before line 2, 3 = after "b = a".
const count = async (sel) => page.locator(sel).count();
await page.keyboard.press("Home");
for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
await page.waitForTimeout(600);
const caption = await page.textContent(".caption");
check(/SAME object/.test(caption ?? ""), `aliasing caption: ${caption}`);
const ptrs = await page.$$eval(".frame .ptr", (els) => els.map((e) => e.dataset.to));
check(ptrs.length === 2 && ptrs[0] === ptrs[1], `two names point to one object: ${JSON.stringify(ptrs)}`);
check((await count(".arrows path.arrow")) >= 2, "arrows drawn");
await page.screenshot({ path: `${OUT}/aliasing.png` });

// Recursion example: play to the deepest step and check frames.
await page.selectOption('select[aria-label="Examples"]', "recursion");
await page.click("button.run");
await page.waitForSelector(".frame", { timeout: 20_000 });
let maxFrames = 0;
const total = Number((await page.textContent(".step-count")).match(/\/ (\d+)/)[1]);
for (let i = 0; i < total; i++) {
  maxFrames = Math.max(maxFrames, await count(".frame"));
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(40);
}
check(maxFrames === 5, `recursion depth shown: ${maxFrames} frames`);
await page.keyboard.press("End");
await page.waitForTimeout(400);
check((await page.textContent(".output pre")).includes("24"), "factorial output 24");

// Linked list: go to the end, screenshot.
await page.selectOption('select[aria-label="Examples"]', "linked");
await page.click("button.run");
await page.waitForSelector(".frame", { timeout: 20_000 });
await page.keyboard.press("End");
await page.waitForTimeout(800);
check((await count(".card.k-instance")) === 3, "three Node objects");
await page.screenshot({ path: `${OUT}/linked-list.png` });

// Classes: methods are rows in the class card, dashed "is a" arrows, and the
// caption says where Python found a method.
await page.selectOption('select[aria-label="Examples"]', "inherit");
await page.click("button.run");
await page.waitForSelector(".frame", { timeout: 20_000 });
const oopCaptions = [];
const oopTotal = Number((await page.textContent(".step-count")).match(/\/ (\d+)/)[1]);
for (let i = 1; i < oopTotal; i++) {
  await page.keyboard.press("ArrowRight");
  oopCaptions.push(await page.textContent(".caption"));
}
await page.waitForTimeout(400);
check((await count(".card.k-function")) === 0, "methods are rows in the class card, not function cards");
check((await count(".method.inherited")) >= 1, "the subclass lists the inherited methods");
check((await count(".tag.over")) === 1, "Dog.speak is marked as an override");
check((await count(".arrows path.arrow.link")) === 2, `dashed "is a" arrows: ${await count(".arrows path.arrow.link")}`);
check(oopCaptions.some((c) => /has no `?intro`?, so Python takes it from the base class `?Animal/.test(c.replace(/\s+/g, " "))), "the caption explains the method lookup");
check(oopCaptions.some((c) => /body of class Dog/.test(c)), "the class body has its own caption");
await page.screenshot({ path: `${OUT}/classes.png` });

// Exception example.
await page.selectOption('select[aria-label="Examples"]', "exception");
await page.click("button.run");
await page.waitForSelector(".frame", { timeout: 20_000 });
await page.keyboard.press("End");
await page.waitForTimeout(400);
check((await page.textContent(".output pre")).includes("caught: invalid literal"), "exception caught output");

// Infinite loop: step limit, no hang.
await page.selectOption('select[aria-label="Examples"]', "aliasing");
await page.click(".code-pane .cm-content");
await page.keyboard.press("Control+a");
await page.keyboard.type("i = 0\nwhile True:\n    i += 1\n");
await page.click("button.run");
await page.waitForSelector(".banner", { timeout: 30_000 });
check((await page.textContent(".banner")).includes("5,000"), "step limit banner");

// Dark mode screenshot.
await page.emulateMedia({ colorScheme: "dark" });
await page.selectOption('select[aria-label="Examples"]', "generator");
await page.click("button.run");
await page.waitForSelector(".frame", { timeout: 20_000 });
for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/generator-dark.png` });
const genCaptions = [];
await page.keyboard.press("Home");
const genTotal = Number((await page.textContent(".step-count")).match(/\/ (\d+)/)[1]);
for (let i = 0; i < genTotal; i++) {
  genCaptions.push(await page.textContent(".caption"));
  await page.keyboard.press("ArrowRight");
}
check(genCaptions.some((c) => /yields 3 and pauses/.test(c)), "generator yield caption");
check(genCaptions.some((c) => /countdown resumes/.test(c)), "generator resume caption");

// Phone width.
await page.setViewportSize({ width: 390, height: 844 });
await page.emulateMedia({ colorScheme: "light" });
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/phone.png`, fullPage: true });

// ------------------------------------------------------------ lessons
await page.setViewportSize({ width: 1400, height: 860 });
await page.emulateMedia({ colorScheme: "light" });
await page.goto(`${BASE}/#/`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector(".lesson-card");
check((await count(".lesson-card")) === 18, `home lists 18 lessons: ${await count(".lesson-card")}`);
await page.screenshot({ path: `${OUT}/home.png`, fullPage: true });

await page.click('a.button:has-text("Start lesson 1")');
await page.waitForSelector(".lesson-panel h1");
check((await page.textContent(".lesson-panel h1")) === "Names and objects", "lesson 1 opens");
await page.waitForSelector('.status[data-status="ready"]', { timeout: 90_000 });
check((await page.textContent(".placeholder"))?.includes("prediction first"), "memory is hidden before the prediction");
check(await page.locator('.beat:has-text("Watch")').isDisabled(), "Watch is locked before the prediction");

await page.click('button:has-text("Next: predict")');
await page.click('.option:has-text("6 5")');
await page.click('button:has-text("Watch it run")');
await page.waitForSelector(".frame", { timeout: 20_000 });
let sawNote = false;
const lessonSteps = Number((await page.textContent(".step-count")).match(/\/ (\d+)/)[1]);
for (let i = 0; i < lessonSteps; i++) {
  if (await count(".teacher-note")) sawNote = true;
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(30);
}
check(sawNote, "a teacher note shows during Watch");
await page.keyboard.press("End");
await page.waitForSelector(".verdict.is-right");
check(true, "the correct prediction is confirmed at the last step");
await page.screenshot({ path: `${OUT}/lesson-watch.png` });

await page.click('button:has-text("Next: change the code")');
check(!(await page.locator(".code-pane.locked").count()), "the editor is unlocked in Tweak");
await page.click(".code-pane .cm-content");
await page.keyboard.press("Control+a");
await page.keyboard.type("x = 5\ny = 6\nprint(x, y\n");
await page.click("button.run");
await page.waitForSelector(".verdict.is-wrong", { timeout: 20_000 });
check(true, `a wrong tweak is reported: ${await page.textContent(".verdict.is-wrong")}`);
await page.click("text=Show a solution");
await page.click('button:has-text("Put it in the editor")');
await page.click("button.run");
await page.waitForSelector(".verdict.is-right", { timeout: 20_000 });
check(true, "the solution meets the tweak goal");

await page.click('button:has-text("Next: check")');
const questions = await count(".choice");
for (let q = 0; q < questions; q++) await page.locator(".choice").nth(q).locator(".option").first().click();
await page.waitForSelector(".finish");
check((await count(".explain")) === questions, `every check answer is explained (${questions})`);
await page.screenshot({ path: `${OUT}/lesson-check.png` });
await page.click('a.button:has-text("Next lesson:")');
await page.waitForSelector(".lesson-panel h1");
check((await page.textContent(".lesson-panel h1")) === "Strings never change", "next lesson opens");

await page.click('a.nav:has-text("Learn")');
await page.waitForSelector(".lesson-card");
check((await count(".lesson-card.done")) === 1, "home marks lesson 1 as done");
check((await page.textContent(".progress-line")).includes("1 of 18"), "home shows 1 of 18 done");

// Recursion lesson, dark mode, deep step.
await page.emulateMedia({ colorScheme: "dark" });
await page.goto(`${BASE}/#/learn/recursion`);
await page.waitForSelector('.status[data-status="ready"]', { timeout: 90_000 });
await page.click('button:has-text("Next: predict")');
await page.click('.option:has-text("4")');
await page.click('button:has-text("Watch it run")');
await page.waitForSelector(".frame", { timeout: 20_000 });
let deepest = 0;
for (let i = 0; i < 12; i++) {
  await page.keyboard.press("ArrowRight");
  deepest = Math.max(deepest, await count(".frame"));
}
await page.waitForTimeout(600);
check(deepest === 5, `recursion lesson shows 5 frames: ${deepest}`);
await page.screenshot({ path: `${OUT}/lesson-recursion-dark.png` });

await page.setViewportSize({ width: 390, height: 844 });
await page.emulateMedia({ colorScheme: "light" });
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/lesson-phone.png`, fullPage: true });
await page.setViewportSize({ width: 1000, height: 800 });
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/lesson-medium.png` });

// ------------------------------------------------------------ motion v2
await page.setViewportSize({ width: 1400, height: 860 });
await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
await page.goto(`${BASE}/#/learn/loops-break-continue`);
await page.waitForSelector('.status[data-status="ready"]', { timeout: 90_000 });
await page.click('button:has-text("Next: predict")');
await page.click('.option:has-text("11")');
await page.click('button:has-text("Watch it run")');
await page.waitForSelector(".frame", { timeout: 20_000 });
check((await count(".hud .chip")) === 5, `counters shown: ${await count(".hud .chip")}`);
const loopCaptions = [];
let sawChanges = false;
let sawToken = false;
const loopSteps = Number((await page.textContent(".step-count")).match(/\/ (\d+)/)[1]);
for (let i = 1; i < loopSteps; i++) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(90);
  if (await count(".fx-token")) sawToken = true;
  loopCaptions.push(await page.textContent(".caption-line"));
  if (await count(".changes .chg")) sawChanges = true;
}
check(loopCaptions.some((c) => /n < 0 → -1 < 0 is True → run the if block/.test(c)), "decision caption with values");
check(loopCaptions.some((c) => /n gets the next item from \[3, 8, -1, 5\]: 8/.test(c)), "for-loop caption with the item");
check(loopCaptions.some((c) => /break → leave the loop/.test(c)), "break caption");
check(sawChanges, "What changed list shows");
check(sawToken, "a value token flies (total += n)");

// A call: argument tokens fly into the new frame; the ring marks a new object.
await page.goto(`${BASE}/#/learn/calling-a-function`);
await page.waitForSelector('.status[data-status="ready"]', { timeout: 90_000 });
await page.click('button:has-text("Next: predict")');
await page.click(".option >> nth=1");
await page.click('button:has-text("Watch it run")');
await page.waitForSelector(".frame", { timeout: 20_000 });
let callToken = false;
let returnToken = false;
for (let i = 1; i < 9; i++) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(80);
  const tokens = await page.$$eval(".fx-token", (els) => els.map((e) => e.textContent));
  const cap = await page.textContent(".caption-line");
  if (/Python calls greet/.test(cap) && tokens.includes("'Ada'")) callToken = true;
  if (/text gets the returned value/.test(cap) && tokens.some((t) => t.startsWith("'Hi Ada"))) returnToken = true;
}
check(callToken, "argument token flies into the new frame");
check(returnToken, "return value token flies back to its name");

// A jump does not animate, and it stops the effects that still run.
await page.keyboard.press("ArrowLeft");
await page.keyboard.press("ArrowRight");
await page.keyboard.press("Home");
await page.keyboard.press("End");
await page.waitForTimeout(60);
check((await count(".fx-token")) === 0, "no tokens on a jump");

// The stage: the camera fits a small picture larger than 1x, the caption is a pill on
// the stage, the code band follows the line, and a step glides frames (FLIP).
const camScale = await page.$eval(".camera", (el) => el.getBoundingClientRect().width / el.offsetWidth);
check(camScale > 1.05, `camera scales a small picture up: ${camScale.toFixed(2)}x`);
check((await count(".stage-wrap .caption-pill .caption")) === 1, "the caption is a pill on the stage");
await page.keyboard.press("Home");
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(400);
const bandA = await page.$eval(".cm-band.on", (el) => el.style.transform).catch(() => "");
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(400);
const bandB = await page.$eval(".cm-band.on", (el) => el.style.transform).catch(() => "");
check(bandA !== "" && bandB !== "" && bandA !== bandB, `the code band moves: ${bandA} -> ${bandB}`);
let sawFlip = false;
for (let i = 0; i < 8 && !sawFlip; i++) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(40);
  sawFlip = await page.evaluate(() => document.getAnimations().some((a) => a.id === "flip"));
}
check(sawFlip, "frames and cards glide (FLIP) when the layout changes");

check((await page.evaluate(() => document.documentElement.dataset.theme)) === "dark", "dark is the default theme");
await page.click(".theme-toggle");
check((await page.evaluate(() => document.documentElement.dataset.theme)) === "light", "the toggle switches to light");
await page.click(".theme-toggle");

check(errors.length === 0, `no page errors ${errors.length ? JSON.stringify(errors) : ""}`);
await browser.close();
process.exit(failed ? 1 : 0);
