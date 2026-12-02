// Put many PNG frames in one contact sheet: node research/contact.mjs out.png a.png b.png ...
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const [out, ...files] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1800, height: 400 } });
await p.setContent(`<body style="margin:0;background:#888;display:flex;flex-wrap:wrap;gap:4px">${files.map((f) => `<div style="color:#fff;font:12px sans-serif">${f.split("/").pop()}<br><img style="width:440px" src="data:image/png;base64,${readFileSync(f).toString("base64")}"></div>`).join("")}</body>`);
await p.screenshot({ path: out, fullPage: true });
await b.close();
