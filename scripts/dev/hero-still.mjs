// Renders the home hero's static fallback from the live WebGL scene, so the still and the 3D
// hero are the same picture.
//
// Usage:
//   PUPPETEER_CORE=/path/to/node_modules/puppeteer-core node scripts/dev/hero-still.mjs [--port 3419] [--no-rebuild]
// puppeteer-core is not a project dependency; point PUPPETEER_CORE at any install of it.
//
// Steps:
// 1. `next build` with NEXT_PUBLIC_HERO_CAPTURE=1 — the only kind of build in which HeroStage
//    honours `?still=1` (it draws the scene frozen at STILL_T, full-screen, above everything).
// 2. `next start`, open `/?still=1` (or `?still=box`) in headless Chrome with real-GPU flags, refuse a software
//    renderer, capture 1920×1080 (desktop), 960×1200 (legacy portrait crop) and 600×750 (`?still=box`,
//    the phone box), and write public/hero/hero-still-{1920,960,box}.webp with sharp.
//    Flags: --webpack (needed inside a worktree), --only 1920|960|box.
// 3. Stop the server and rebuild without the flag (skip with --no-rebuild), so .next is never
//    left holding a capture build.
import path from "node:path";
import { existsSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { isSoftwareRenderer } from "../../src/hero/capabilities.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "public/hero");
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const PORT = Number(arg("--port") ?? 3419);
const WEBPACK = process.argv.includes("--webpack");
const ONLY = arg("--only");
const REBUILD = !process.argv.includes("--no-rebuild");

const spec = process.env.PUPPETEER_CORE ?? "puppeteer-core";
const { default: puppeteer } = await import(
  spec.startsWith("/") ? pathToFileURL(path.join(spec, existsSync(path.join(spec, "lib/esm/puppeteer/puppeteer-core.js")) ? "lib/esm/puppeteer/puppeteer-core.js" : "lib/puppeteer/puppeteer-core.js")).href : spec
);

// `query` is the capture URL query: `still=box` frames the plant for the 4:5 phone box (600×750 at
// dpr 1; Scene forces dpr 1 in still mode, so a 2x device scale would only upscale).
const SHOTS = [
  { name: "hero-still-1920.webp", width: 1920, height: 1080, quality: 78, query: "still=1", key: "1920" },
  { name: "hero-still-960.webp", width: 960, height: 1200, quality: 76, query: "still=1", key: "960" },
  { name: "hero-still-box.webp", width: 600, height: 750, quality: 78, query: "still=box", key: "box" },
].filter((s) => !ONLY || s.key === ONLY);

function build(capture) {
  const env = { ...process.env };
  if (capture) env.NEXT_PUBLIC_HERO_CAPTURE = "1";
  else delete env.NEXT_PUBLIC_HERO_CAPTURE;
  console.log(capture ? "Building with NEXT_PUBLIC_HERO_CAPTURE=1…" : "Rebuilding without the capture flag…");
  const r = spawnSync("npx", ["next", "build", ...(WEBPACK ? ["--webpack"] : [])], { cwd: ROOT, env, stdio: "inherit" });
  if (r.status !== 0) throw new Error("next build failed");
}

async function waitForServer(url) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server did not start at ${url}`);
}

build(true);
const server = spawn("npx", ["next", "start", "-p", String(PORT)], { cwd: ROOT, stdio: "ignore", detached: true });
try {
  await waitForServer(`http://localhost:${PORT}/`);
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
      await page.goto(`http://localhost:${PORT}/?${s.query}`, { waitUntil: "networkidle0" });
      await page.waitForSelector('[data-hero-mode="still"][data-hero-ready="1"]', { timeout: 30000 });
      await new Promise((r) => setTimeout(r, 400));
      const renderer = await page.evaluate(() => {
        const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
        if (!gl) return "";
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      });
      if (!renderer || isSoftwareRenderer(renderer)) throw new Error(`No GPU WebGL (renderer: ${renderer || "none"}); not capturing.`);
      const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: s.width, height: s.height } });
      const file = path.join(OUT, s.name);
      await sharp(png).webp({ quality: s.quality, effort: 6, smartSubsample: true }).toFile(file);
      console.log(`${file}  (${s.width}×${s.height}, GPU: ${renderer})`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {}
}
if (REBUILD) build(false);
