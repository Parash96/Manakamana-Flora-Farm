// Renders the home hero's static fallback from the live WebGL scene, so the still and the 3D
// hero are the same picture.
//
// Usage (with the app running, e.g. `npm run build && npx next start -p 3417`):
//   PUPPETEER_CORE=/path/to/node_modules/puppeteer-core node scripts/dev/hero-still.mjs [--url http://127.0.0.1:3417/]
// puppeteer-core is not a project dependency; point PUPPETEER_CORE at any install of it.
//
// It opens `<url>?still=1` (HeroStage then draws the scene frozen at STILL_T, full-screen, above
// everything) in headless Chrome with real-GPU flags, captures 1920×1080 (desktop) and 960×1200
// (portrait crop for phones), and writes public/hero/hero-still-{1920,960}.webp with sharp.
import path from "node:path";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "public/hero");
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const argUrl = process.argv.indexOf("--url");
const BASE = argUrl > -1 ? process.argv[argUrl + 1] : "http://127.0.0.1:3417/";

const spec = process.env.PUPPETEER_CORE ?? "puppeteer-core";
const { default: puppeteer } = await import(spec.startsWith("/") ? pathToFileURL(path.join(spec, "lib/esm/puppeteer/puppeteer-core.js")).href : spec);

const SHOTS = [
  { name: "hero-still-1920.webp", width: 1920, height: 1080, quality: 78 },
  { name: "hero-still-960.webp", width: 960, height: 1200, quality: 76 },
];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--ignore-gpu-blocklist", "--use-angle=metal", "--enable-gpu-rasterization", "--hide-scrollbars"],
});
try {
  await mkdir(OUT, { recursive: true });
  for (const s of SHOTS) {
    const page = await browser.newPage();
    page.on("console", (m) => m.type() === "error" && console.error("[page]", m.text()));
    page.on("pageerror", (e) => console.error("[page]", e.message));
    await page.setViewport({ width: s.width, height: s.height, deviceScaleFactor: 1 });
    const url = new URL(BASE);
    url.searchParams.set("still", "1");
    await page.goto(url.href, { waitUntil: "networkidle0" });
    await page.waitForSelector('[data-hero-mode="still"][data-hero-ready="1"]', { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 400));
    const renderer = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
    });
    if (/swiftshader|llvmpipe|software/i.test(renderer)) throw new Error(`No GPU: renderer is ${renderer}`);
    const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: s.width, height: s.height } });
    const file = path.join(OUT, s.name);
    await sharp(png).webp({ quality: s.quality, effort: 6, smartSubsample: true }).toFile(file);
    console.log(`${file}  (${s.width}×${s.height}, GPU: ${renderer})`);
    await page.close();
  }
} finally {
  await browser.close();
}
