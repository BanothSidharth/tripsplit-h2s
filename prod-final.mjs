import puppeteer from "puppeteer-core";
import jsQR from "jsqr";
const exe = "/Users/sidharth/.cache/puppeteer/chrome/mac_arm-158.0.8127.91/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const BASE = "https://tripsplit-h2s.vercel.app";
const ok = (l, c, x = "") => console.log(`${c ? "PASS" : "FAIL"} ${l} ${x}`);
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
const p = await b.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e).slice(0, 100)));
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(BASE, { waitUntil: "networkidle0" });
const { code } = await p.evaluate(async () => await (await fetch("/api/demo", { method: "POST" })).json());
await p.goto(`${BASE}/t/${code}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1800));

await p.click(".code-qr");
await new Promise((r) => setTimeout(r, 1200));
const pixels = await p.evaluate(async () => {
  const svg = document.querySelector(".qr-box svg");
  const xml = new XMLSerializer().serializeToString(svg);
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(xml))); });
  const c = document.createElement("canvas"); c.width = 480; c.height = 480;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 480, 480);
  ctx.drawImage(img, 0, 0, 480, 480);
  return [...ctx.getImageData(0, 0, 480, 480).data];
});
const decoded = jsQR(Uint8ClampedArray.from(pixels), 480, 480);
ok("QR encodes the production url", decoded?.data === `${BASE}/t/${code}`, decoded?.data ?? "no decode");

const headers = await p.evaluate(async () => {
  const res = await fetch("/api/trips/AAAAAA");
  return { nosniff: res.headers.get("x-content-type-options"), frame: res.headers.get("x-frame-options"), cache: res.headers.get("cache-control") };
});
ok("security headers on api", headers.nosniff === "nosniff" && headers.frame === "SAMEORIGIN" && (headers.cache || "").includes("no-store"), JSON.stringify(headers));

const pin = await p.evaluate(async (c) => (await (await fetch(`/api/trips/${c}`)).json()).myPin, code);
ok("demo pin 1234 in production", pin === "1234", String(pin));

await p.screenshot({ path: "/tmp/prod-qr.png" });
ok("no page errors", errors.length === 0, errors[0] ?? "");
await b.close();
