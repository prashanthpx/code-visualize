// Browser smoke test: open codeanima, wait for Pyodide, run examples, check the view.
// Runs in the Playwright container: make e2e
import { chromium } from "playwright";

const BASE = process.env.CODEANIMA_URL ?? "http://web:5173";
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
await page.waitForSelector(".stage-wrap.concept", { timeout: 20_000 });

// The Concept view opens first for OOP code: blueprint tiles in a family tree, objects
// on the floor, a story timeline and an ideas checklist.
check(true, "the Concept view opens first for code with inheritance");
const cTotal = Number((await page.textContent(".step-count")).match(/\/ (\d+)/)[1]);

// 3D is the default: blocks on an isometric floor, a child class stands on its parent.
check((await count(".stage-wrap.iso")) === 1, "the Concept view opens in 3D");
let saw3dMsg = false;
let sawFound = false;
let sawBuilt = false;
for (let i = 1; i < cTotal; i++) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(30);
  saw3dMsg = saw3dMsg || (await count(".i-msg")) > 0;
  sawFound = sawFound || (await count(".i-drawer.found")) > 0;
  sawBuilt = sawBuilt || (await count(".i-edge.built.on")) > 0;
}
check((await count(".i-class")) === 2 && (await count('.i-class[data-level="1"]')) === 1, "3D: two class blocks, Dog under Animal in the tree");
check((await count(".i-obj")) === 1 && sawBuilt, "3D: the object block stands on the floor, built from Dog");
check((await page.getAttribute(".i-class .i-outline", "d")).includes("Q"), "3D: the blocks have rounded corners");
check((await count(".i-edge.isa")) === 1 && (await count(".i-replay")) === 1, "3D: an is-a link, and a Replay button");
check((await count(".i-ccard .i-drawer")) === 4, `3D: a card row for each own method (Animal 3, Dog 1): ${await count(".i-ccard .i-drawer")}`);
check(saw3dMsg && sawFound, "3D: the message token goes down the stack and finds the drawer");
await page.screenshot({ path: `${OUT}/concept-3d.png` });

// The flat cards.
await page.click(".dim-switch button:has-text('Flat')");
await page.waitForSelector(".c-camera", { timeout: 5_000 });
await page.keyboard.press("Home");
const tags = new Set();
let sawMsg = false;
for (let i = 1; i < cTotal; i++) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(30);
  tags.add(await page.textContent(".caption-tag").catch(() => ""));
  sawMsg = sawMsg || (await count(".c-msg")) > 0;
}
check((await count(".c-class")) === 2, `two blueprint tiles: ${await count(".c-class")}`);
check((await count(".c-edge.isa")) === 1, "an is-a edge joins Dog to Animal");
check((await count(".c-obj")) === 1 && (await count(".c-edge.built")) === 1, "the object stands on the floor, built from Dog");
check((await count(".c-slot.inherited")) >= 1, "Dog shows the methods that it inherits");
check(sawMsg, "a method call sends a message token");
check(tags.has("Inheritance") && tags.has("Object"), `idea tags on the caption: ${[...tags].join(", ")}`);
check((await count(".story-beat")) >= 4 && (await count(".idea.seen")) >= 3, "the story timeline and the ideas checklist fill in");
await page.screenshot({ path: `${OUT}/concept.png` });
await page.click(".story-beat:first-child button");
await page.waitForTimeout(200);
check((await page.textContent(".story-beat.now .story-label")) === "class Animal", "a click on the timeline jumps to that moment");

// The same run in the Memory view.
await page.click(".lens-switch button:has-text('Memory')");
await page.waitForSelector(".frame", { timeout: 5_000 });
await page.keyboard.press("Home");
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

// The OOP tour: Python refuses to build the abstract class, `super()` asks the real
// parent, one message gets different answers, and a `_private` name stays inside.
await page.selectOption('select[aria-label="Examples"]', "oop-tour");
await page.click("button.run");
await page.waitForSelector(".stage-wrap.concept", { timeout: 20_000 });
await page.click('.story-beat button:has-text("refused")');
await page.waitForTimeout(300);
check((await count(".c-class.refused .c-stamp")) === 1, "the abstract class gets a can't-build stamp");
const tourCaps = [];
await page.keyboard.press("Home");
const tourTotal = Number((await page.textContent(".step-count")).match(/\/ (\d+)/)[1]);
for (let i = 1; i < tourTotal; i++) {
  await page.keyboard.press("ArrowRight");
  const tag = await page.textContent(".caption-tag").catch(() => "");
  tourCaps.push(`${tag}: ${await page.textContent(".caption")}`.replace(/\s+/g, " "));
}
check(tourCaps.some((c) => /super\(\) skips the own class and asks the parent Rect/.test(c)), "super() asks the real parent (Rect)");
check(tourCaps.some((c) => /^Polymorphism: Same message, different answer/.test(c)), "the polymorphism beat is found");
check((await count(".c-private .c-attr")) === 1, "the _r attribute stays inside the Circle object");
const storyLabels = await page.locator(".story-beat .story-label").allTextContents();
check(storyLabels.every((l) => l !== "build shape"), `list items are not named after the loop variable: ${storyLabels.join(", ")}`);
check((await count(".idea")) === 7 && (await count(".idea.seen")) === 7, `all the ideas of the tour are ticked: ${await count(".idea.seen")}/${await count(".idea")}`);

// The tour in 3D: the stamp on the abstract block, and _r on the hidden side of Circle.
await page.click(".dim-switch button:has-text('3D')");
await page.waitForSelector(".i-scene", { timeout: 5_000 });
check((await count(".i-private .i-drawer")) === 1, "3D: the _r attribute is in the inside part of the Circle card");
check((await count('.i-class[data-level="2"]')) === 1, "3D: Square is two levels under Shape");
await page.keyboard.press("Home");
await page.click('.story-beat button:has-text("refused")');
await page.waitForTimeout(300);
check((await count(".i-class.refused")) === 1 && (await count(".i-stamp")) === 1, "3D: the abstract block gets a can't-build stamp");
await page.screenshot({ path: `${OUT}/oop-tour-3d.png` });
await page.screenshot({ path: `${OUT}/oop-tour.png` });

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
// The landing page: Python is a link, Go is grayed out and is not a link; the demo plays by itself.
await page.waitForSelector(".lang-card");
check((await count(".lang-card")) === 2, `the landing page shows 2 languages: ${await count(".lang-card")}`);
check(
  (await count("a.lang-card")) === 1 && (await page.textContent(".lang-card.planned"))?.includes("Go"),
  "Python is a link; Go is grayed out and is not a link",
);
await page.waitForSelector(".hero-demo .stage-wrap", { timeout: 30_000 });
const demoAt = await page.textContent(".hero-demo figcaption");
await page.waitForTimeout(3500);
check(demoAt !== (await page.textContent(".hero-demo figcaption")), `the landing demo plays by itself: ${demoAt.trim().slice(0, 14)}…`);
await page.screenshot({ path: `${OUT}/landing.png` });
check((await count(".land-stats dd")) === 4, "the landing page shows 4 numbers about the course");
check((await count(".level-card")) === 4 && (await count(".level-card ol a")) === 18, "the landing page shows 4 level cards with 18 lessons");
await page.fill(".land-search input", "recursion");
check((await page.textContent(".land-search .search-hit.on"))?.includes("Recursion and the call stack"), "the landing search finds the recursion lesson");
await page.keyboard.press("Enter");
await page.waitForSelector('.lesson-head h1:has-text("Recursion")');
check(true, "Enter in the search opens the lesson");
await page.goto(`${BASE}/#/go`);
check((await page.textContent("h1"))?.includes("Go is coming soon"), "#/go says that Go is coming soon");
await page.goto(`${BASE}/#/learn/recursion`);
await page.waitForSelector(".lesson-head h1");
check((await page.evaluate(() => location.hash)) === "#/python/learn/recursion", "an old lesson link moves to #/python/learn/…");
await page.click('a.lang-card, a.nav:has-text("Learn")');
await page.waitForSelector(".lesson-card");
check((await page.evaluate(() => location.hash)) === "#/python", "Learn opens the Python course at #/python");
check((await count(".hub-tree .tree-lesson")) === 18, `the course page shows the open tree with 18 lessons: ${await count(".hub-tree .tree-lesson")}`);
check((await count(".lesson-card")) === 18, `home lists 18 lessons: ${await count(".lesson-card")}`);
await page.screenshot({ path: `${OUT}/home.png`, fullPage: true });

await page.click('a.button:has-text("Start lesson 1")');
await page.waitForSelector(".lesson-head h1");
check((await page.textContent(".lesson-head h1")) === "Names and objects", "lesson 1 opens");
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
await page.waitForSelector(".lesson-head h1");
check((await page.textContent(".lesson-head h1")) === "Strings never change", "next lesson opens");

await page.click('a.nav:has-text("Learn")');
await page.waitForSelector(".lesson-card");
check((await count(".lesson-card.done")) === 1, "home marks lesson 1 as done");
check((await page.textContent(".progress-line")).includes("1 of 18"), "home shows 1 of 18 done");
check((await count(".hub-tree .tree-lesson.done")) === 1, "the tree marks lesson 1 as done");

// The course tree on a lesson: a rail by default; "[" opens it; a click on a lesson goes there.
await page.click('.hub-tree a.tree-lesson:has-text("Strings never change")');
await page.waitForSelector(".rail");
check(!(await count(".tree-pop")) && !(await count(".tree-col")), "the lesson page starts with the rail, not the open tree");
check((await count(".rail-dot")) === 5 && (await count(".rail-dot.done")) === 1, "the rail shows the 5 lessons of level 1, one done");
await page.keyboard.press("[");
await page.waitForSelector(".tree-pop");
check((await page.textContent(".tree-pop .tree-lesson.current"))?.includes("Strings never change"), "the tree marks the current lesson");
check((await count(".tree-pop .tree-lang.planned")) === 1 && !(await count(".tree-pop .tree-lang.planned a")), "Go is grayed out in the tree");
await page.click('.tree-pop button.tree-row:has-text("Functions")');
await page.click('.tree-pop a.tree-lesson:has-text("Closures remember")');
await page.waitForSelector('.lesson-head h1:has-text("Closures remember")');
check(!(await count(".tree-pop")), "a lesson in the tree opens and the tree closes");
await page.keyboard.press("[");
await page.click(".tree-pin");
await page.waitForSelector(".tree-col");
await page.reload();
await page.waitForSelector(".lesson-head h1");
check((await count(".tree-col")) === 1, "a pinned tree stays open after a reload");
await page.click(".tree-pin");
check((await count(".rail")) === 1, "Fold puts the tree back in the rail");
await page.keyboard.press("/");
await page.waitForSelector(".tree-pop .search input:focus");
await page.keyboard.type("dict");
await page.keyboard.press("Enter");
await page.waitForSelector('.lesson-head h1:has-text("Dictionaries")');
check(!(await count(".tree-pop")), "/ opens the tree search, and Enter opens the first result");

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

// The story: written scenes, the scene bar, Shift+→, the goals, the key idea, Up next, guided mode.
await page.goto(`${BASE}/#/python/learn/recursion`);
await page.waitForSelector('.status[data-status="ready"]', { timeout: 90_000 });
await page.click('button:has-text("Next: predict")');
await page.click('.option:text-is("4")');
await page.click('button:has-text("Watch it run")');
await page.waitForSelector(".scene", { timeout: 20_000 });
check((await count(".scene-bar li")) === 7, `the recursion lesson has 7 scenes in the scene bar: ${await count(".scene-bar li")}`);
check((await page.textContent(".scene-title"))?.includes("A function that calls itself"), "the first scene shows at step 1");
check((await count(".scene-goals li")) === 3 && (await count(".scene-key")) === 1, "the first scene shows the goals and a key idea");
await page.keyboard.press("Shift+ArrowRight");
await page.waitForTimeout(200);
check((await page.textContent(".scene-count"))?.includes("Scene 2 / 7"), "Shift+→ goes to the next scene");
await page.click('.scene-bar button:has-text("Base case")');
await page.waitForTimeout(300);
check((await page.textContent(".step-count"))?.includes("step 15 /"), `a click on "Base case" goes to step 15: ${await page.textContent(".step-count")}`);
check((await count(".frame")) === 5, `the base case shows 4 fact frames and the global frame: ${await count(".frame")}`);
check((await count(".scene-bar li.past")) === 4, "the scene bar marks the 4 scenes before as seen");
await page.keyboard.press("End");
await page.waitForTimeout(200);
check((await page.textContent(".scene-next"))?.includes("Closures remember"), "the last scene shows Up next");
check((await count(".scene .verdict.is-right")) === 1, "the last scene confirms the prediction");
await page.click('.scene-bar button:has-text("Coming back")');
await page.selectOption('select[aria-label="Speed"]', "4");
await page.click('.scene-controls button:has-text("Guided")');
check((await page.textContent(".scene-controls button"))?.includes("Stop guide"), "guided mode starts");
await page.waitForFunction(() => document.querySelector(".scene-count")?.textContent?.includes("Scene 7 / 7"), null, { timeout: 40_000 });
check((await page.textContent(".step-count"))?.includes("step 20 / 20"), "guided mode tells a scene, plays its steps and stops at the next scene");
await page.click('.scene-controls button:has-text("Stop guide")');

check((await page.evaluate(() => document.documentElement.dataset.theme)) === "dark", "dark is the default theme");
await page.click(".theme-toggle");
check((await page.evaluate(() => document.documentElement.dataset.theme)) === "light", "the toggle switches to light");
await page.click(".theme-toggle");

check(errors.length === 0, `no page errors ${errors.length ? JSON.stringify(errors) : ""}`);
await browser.close();
process.exit(failed ? 1 : 0);
