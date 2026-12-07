import puppeteer from "puppeteer-core";
const exe = "/Users/sidharth/.cache/puppeteer/chrome/mac_arm-158.0.8127.91/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
const page = await browser.newPage();
await page.setViewport({ width: 420, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto("https://tripsplit-h2s.vercel.app", { waitUntil: "networkidle0" });

const recorder = await page.screencast({ path: "/tmp/test-rec.webm" });
console.log("recorder methods:", Object.getOwnPropertyNames(Object.getPrototypeOf(recorder)));
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => window.scrollBy(0, 400));
await new Promise((r) => setTimeout(r, 1200));
await page.evaluate(() => window.scrollBy(0, 400));
await new Promise((r) => setTimeout(r, 1000));
await recorder.stop();
await page.close();
await browser.close();
console.log("stopped");
