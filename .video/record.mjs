import puppeteer from "puppeteer-core";

const exe = "/Users/sidharth/.cache/puppeteer/chrome/mac_arm-158.0.8127.91/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const base = "https://tripsplit-h2s.vercel.app";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--hide-scrollbars", "--force-color-profile=srgb"] });

const TAP_CSS = `
window.__tapStyle = document.createElement('style');
window.__tapStyle.textContent = '@keyframes tapPulse{0%{transform:translate(-50%,-50%) scale(.3);opacity:.85}70%{opacity:.25}100%{transform:translate(-50%,-50%) scale(2.4);opacity:0}}' +
'.tapdot{position:fixed;z-index:99999;width:46px;height:46px;border-radius:50%;pointer-events:none;' +
'background:radial-gradient(circle,rgba(255,138,76,.95),rgba(255,107,177,.55) 55%,rgba(160,140,255,0) 72%);' +
'animation:tapPulse .55s ease-out forwards}';
document.head.appendChild(window.__tapStyle);
window.__tap = (x, y) => { const d = document.createElement('div'); d.className='tapdot'; d.style.left=x+'px'; d.style.top=y+'px'; document.body.appendChild(d); setTimeout(()=>d.remove(), 600); };
`;

async function tap(page, selector) {
  const box = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  if (!box) throw new Error(`no element ${selector}`);
  await page.evaluate((x, y) => window.__tap(x, y), box.x, box.y);
  await sleep(140);
  await page.mouse.click(box.x, box.y);
  await sleep(160);
}

async function tapText(page, text, selector = "button") {
  const box = await page.evaluate((t, sel) => {
    const el = [...document.querySelectorAll(sel)].find((n) => n.textContent.trim().includes(t));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, text, selector);
  if (!box) throw new Error(`no ${selector} containing ${text}`);
  await page.evaluate((x, y) => window.__tap(x, y), box.x, box.y);
  await sleep(140);
  await page.mouse.click(box.x, box.y);
  await sleep(160);
}

async function scene(index, seconds, setup, run) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 540, height: 1108, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.evaluate(TAP_CSS);
  await setup(page);
  await page.evaluate(TAP_CSS);
  await sleep(400);

  const rec = await page.screencast({ path: `clip/${String(index).padStart(2, "0")}.webm` });
  const started = Date.now();
  await run(page);
  const left = seconds * 1000 - (Date.now() - started);
  if (left > 0) await sleep(left);
  await rec.stop();
  await ctx.close();
  console.log("clip", index, `${((Date.now() - started) / 1000).toFixed(1)}s`);
}

async function openDemo(page) {
  const { code } = await page.evaluate(async () => (await fetch("/api/demo", { method: "POST" })).json());
  await page.goto(`${base}/t/${code}`, { waitUntil: "networkidle0" });
  await sleep(900);
  return code;
}

const tab = (page, name) =>
  page.evaluate((n) => [...document.querySelectorAll(".tab")].find((t) => t.textContent.includes(n))?.click(), name);

// 1 — landing
await scene(1, 3.6, async () => {}, async (page) => {
  await sleep(300);
  await page.evaluate(() => window.scrollBy({ top: 170, behavior: "smooth" }));
  await sleep(1300);
  await page.evaluate(() => window.scrollBy({ top: 240, behavior: "smooth" }));
  await sleep(1600);
});

// 2 — route
await scene(2, 5.7, openDemo, async (page) => {
  await page.evaluate(() => window.scrollBy({ top: 110, behavior: "smooth" }));
  await sleep(1400);
  await page.evaluate(() => window.scrollBy({ top: 330, behavior: "smooth" }));
  await sleep(1500);
  await tap(page, ".stop");
  await sleep(900);
});

// 3 — join
await scene(3, 5.9, async (page) => {
  const admin = await browser.createBrowserContext();
  const adminPage = await admin.newPage();
  await adminPage.goto(base, { waitUntil: "networkidle0" });
  const { code } = await adminPage.evaluate(async () => (await fetch("/api/demo", { method: "POST" })).json());
  await adminPage.close();
  await admin.close();
  await page.goto(`${base}/t/${code}`, { waitUntil: "networkidle0" });
  await sleep(1000);
}, async (page) => {
  await sleep(300);
  await page.click("#join-name");
  await page.type("#join-name", "Priya", { delay: 95 });
  await sleep(300);
  await tapText(page, "Join the trip", "button");
  await sleep(1500);
  await tab(page, "Balances");
  await sleep(900);
  await page.evaluate(() => window.scrollBy({ top: 240, behavior: "smooth" }));
  await sleep(1100);
});

// 4 — expense
await scene(4, 5.1, async (page) => {
  await openDemo(page);
  await tab(page, "Expenses");
  await sleep(900);
}, async (page) => {
  await sleep(300);
  await tap(page, ".fab");
  await sleep(700);
  await page.type("#expense-amount", "850", { delay: 70 });
  await page.type("#expense-title", "Scooter fuel", { delay: 45 });
  await sleep(400);
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.sheet button[type="submit"]')].at(-1);
    const r = btn.getBoundingClientRect();
    window.__tap(r.left + r.width / 2, r.top + r.height / 2);
    btn.click();
  });
  await sleep(1400);
});

// 5 — balances
await scene(5, 2.0, async (page) => {
  await openDemo(page);
  await tab(page, "Balances");
  await sleep(900);
}, async (page) => {
  await sleep(300);
  await page.evaluate(() => window.scrollBy({ top: 160, behavior: "smooth" }));
  await sleep(1500);
});

// 6 — settle
await scene(6, 10.0, openDemo, async (page) => {
  await tab(page, "Settle");
  await sleep(1200);
  await page.evaluate(() => window.scrollBy({ top: 330, behavior: "smooth" }));
  await sleep(1500);
  await page.evaluate(() => window.scrollBy({ top: 360, behavior: "smooth" }));
  await sleep(1600);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await sleep(1100);
  await tapText(page, "Close the trip", "button");
  await sleep(1500);
  await page.evaluate(() => window.scrollBy({ top: 160, behavior: "smooth" }));
  await sleep(1200);
});

// 7 — dark
await scene(7, 3.6, async (page) => {
  await openDemo(page);
  await tab(page, "Settle");
  await sleep(900);
}, async (page) => {
  await sleep(300);
  await tap(page, ".theme-toggle");
  await sleep(1200);
  await page.evaluate(() => window.scrollBy({ top: 210, behavior: "smooth" }));
  await sleep(1500);
});

await browser.close();
console.log("recorded");
