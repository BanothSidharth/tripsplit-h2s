import puppeteer from "puppeteer-core";
import { readFileSync, writeFileSync } from "node:fs";

const exe = "/Users/sidharth/.cache/puppeteer/chrome/mac_arm-158.0.8127.91/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const b64 = (p) => readFileSync(p).toString("base64");
const fraunces = b64("../public/fonts/fraunces.woff2");
const manrope = b64("../public/fonts/manrope.woff2");

const scenes = [
  ["01", "Planning", "Plan the whole trip", "Stops, dates and notes in one place."],
  ["02", "Route", "A mode for every leg", "Car, bus, train, flight, bike or walk — per journey."],
  ["03", "Joining", "One link, no signup", "Late joiners are only charged from their day."],
  ["04", "Expenses", "Equal or exact splits", "Who paid, who shared it — logged in seconds."],
  ["05", "Balances", "Live, always", "Paid minus consumed, recomputed on every change."],
  ["06", "Settlement", "The fewest transfers", "Total, category and day charts, one clean plan."],
  ["07", "Fair", "First stop to last", "Integer paise. Zero rounding drift."],
];

const html = (eyebrow, title, sub) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:F;src:url(data:font/woff2;base64,${fraunces}) format('woff2');font-weight:300 700}
@font-face{font-family:M;src:url(data:font/woff2;base64,${manrope}) format('woff2');font-weight:400 800}
*{margin:0;box-sizing:border-box}
body{width:1160px;height:1080px;background:transparent;display:flex;align-items:center;padding-left:40px}
.card{width:1080px}
.eyebrow{display:flex;align-items:center;gap:14px;font-family:M;font-weight:800;font-size:19px;letter-spacing:.24em;text-transform:uppercase;color:#f0b49a}
.eyebrow:before{content:"";width:46px;height:3px;border-radius:3px;background:linear-gradient(118deg,#ff8a4c,#ff6fb1 50%,#a08cff)}
h1{font-family:F;font-weight:600;font-size:92px;line-height:1.02;letter-spacing:-0.035em;margin-top:26px;color:#fdf6ee}
h1 em{font-style:normal;background:linear-gradient(118deg,#ff8a4c,#ff6fb1 48%,#a08cff);-webkit-background-clip:text;background-clip:text;color:transparent}
p{font-family:M;font-weight:500;font-size:31px;line-height:1.4;color:#c8bcb2;margin-top:30px;max-width:900px}
</style></head><body><div class="card">
<div class="eyebrow">${eyebrow}</div>
<h1>${title}</h1>
<p>${sub}</p>
</div></body></html>`;

const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--force-color-profile=srgb"] });
const page = await browser.newPage();
await page.setViewport({ width: 1160, height: 1080, deviceScaleFactor: 1 });

for (const [n, eyebrow, title, sub] of scenes) {
  await page.setContent(html(eyebrow, title, sub), { waitUntil: "load", timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: `cap/${n}.png`, omitBackground: true });
  console.log("cap", n);
}
await browser.close();
