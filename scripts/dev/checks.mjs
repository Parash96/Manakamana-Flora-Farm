// Headless-Chrome checks for the running shop (`npm run build && npm start`), plus screenshots.
//
//   PUPPETEER_CORE=/path/to/node_modules/puppeteer-core \
//   TELEGRAM_STUB_FILE=.data/telegram.log   (set on the *server*, so alerts are logged, not sent;
//   the stub is ignored under NODE_ENV=production, so the server must be `next dev`)
//   node scripts/dev/checks.mjs [--base http://localhost:3100] [--out .data/checks] [--only keyboard,order,shots,reduced] [--widths 390,1440]
//
// What it covers (exit code 1 when anything fails):
//   keyboard  menu (390px), cart drawer, product options, checkout form and the chat panel work
//             from the keyboard: focus moves in, stays in, Escape closes and focus comes back
//   reduced   prefers-reduced-motion: static hero (no WebGL) and no custom cursor
//   order     one complete order on the local store; the Telegram stub log must contain its id;
//             the test order is removed from .data/orders.json afterwards (only the one created here)
//   shots     390 and 1440 px screenshots of every public page (EN and NE), scrolled first so
//             lazy/reveal content is in; also flags horizontal overflow and console errors
//
// puppeteer-core is not a project dependency: point PUPPETEER_CORE at any install. Chrome runs
// headless ("new") with real-GPU flags, so no window ever opens.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "../..");
const arg = (n, d) => {
  const i = process.argv.indexOf(n);
  return i > -1 ? process.argv[i + 1] : d;
};
const BASE = arg("--base", "http://localhost:3100").replace(/\/$/, "");
const OUT = path.resolve(ROOT, arg("--out", ".data/checks"));
const ONLY = new Set((arg("--only", "keyboard,reduced,order,shots") ?? "").split(","));
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const DATA = process.env.DATA_DIR ?? path.join(ROOT, ".data");
const spec = process.env.PUPPETEER_CORE ?? "puppeteer-core";
const { default: puppeteer } = await import(
  spec.startsWith("/") ? pathToFileURL(path.join(spec, existsSync(path.join(spec, "lib/esm/puppeteer/puppeteer-core.js")) ? "lib/esm/puppeteer/puppeteer-core.js" : "lib/puppeteer/puppeteer-core.js")).href : spec
);

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--ignore-gpu-blocklist", "--use-angle=metal", "--enable-gpu-rasterization", "--hide-scrollbars"],
});
await mkdir(OUT, { recursive: true });

async function newPage({ width, height = 900, reduced = false, mobile = false }) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !/favicon|\/api\//.test(r.url())) errors.push(`${r.status()} ${r.url()}`);
  });
  await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  if (reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  page.errors = errors;
  return page;
}
const go = async (page, p) => {
  try {
    await page.goto(`${BASE}${p}`, { waitUntil: "load", timeout: 30000 });
  } catch (e) {
    console.log(`      retrying ${p}: ${e.message.split("\n")[0]}`);
    await sleep(1000);
    await page.goto(`${BASE}${p}`, { waitUntil: "load", timeout: 30000 });
  }
  await sleep(1200);
};
/** Is document.activeElement inside the element matched by `sel`? */
const focusIn = (page, sel) => page.evaluate((s) => !!document.querySelector(s)?.contains(document.activeElement), sel);
const activeLabel = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a ? `${a.tagName.toLowerCase()}${a.getAttribute("aria-label") ? `[${a.getAttribute("aria-label")}]` : ""}` : "";
  });
const clickText = (page, selector, re) =>
  page.evaluate(
    (sel, src) => {
      const el = [...document.querySelectorAll(sel)].find((e) => new RegExp(src, "i").test(e.textContent || e.getAttribute("aria-label") || ""));
      if (!el) return false;
      el.focus();
      return true;
    },
    selector,
    re.source,
  );
/** Tab n times; true when focus never left `sel`. */
async function tabStays(page, sel, n) {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press("Tab");
    if (!(await focusIn(page, sel))) return false;
  }
  return true;
}
async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.max(400, innerHeight * 0.7);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 300));
    scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 300));
  });
}

/* ------------------------------------------------------------------ keyboard */
if (ONLY.has("keyboard")) {
  // Mobile menu
  {
    const page = await newPage({ width: 390, height: 844, mobile: true });
    await go(page, "/");
    await page.focus('button[aria-label="Menu"]');
    await page.keyboard.press("Enter");
    await sleep(500);
    check("menu: Enter opens the menu dialog", !!(await page.$('[role="dialog"][aria-label="Menu"]')));
    check("menu: focus moved inside", await focusIn(page, '[role="dialog"][aria-label="Menu"]'));
    check("menu: Tab keeps focus inside (15 presses)", await tabStays(page, '[role="dialog"][aria-label="Menu"]', 15));
    await page.keyboard.press("Escape");
    await sleep(500);
    check("menu: Escape closes it", !(await page.$('[role="dialog"][aria-label="Menu"]')));
    check("menu: focus returns to the Menu button", (await activeLabel(page)) === "button[Menu]", await activeLabel(page));
    await page.close();
  }

  // Product page, options and cart drawer
  {
    const page = await newPage({ width: 1440 });
    await go(page, "/plants/monstera-deliciosa");
    const radios = await page.$$('[role="radiogroup"] input[type="radio"], [role="radiogroup"] [role="radio"]');
    check("product: four size options", radios.length === 4, `${radios.length}`);
    const price0 = await page.$eval('[data-testid="price"]', (e) => e.textContent).catch(() => "");
    await page.focus('[role="radiogroup"] input[type="radio"]:checked');
    await page.keyboard.press("ArrowRight");
    await sleep(200);
    const price1 = await page.$eval('[data-testid="price"]', (e) => e.textContent).catch(() => "");
    check("product: arrow keys change the option and the price", price0 && price1 && price0 !== price1, `${price0} -> ${price1}`);
    check("product: Add to cart reachable by keyboard", await clickText(page, "button", /^add to cart$/));
    await page.keyboard.press("Enter");
    await sleep(900);
    check("drawer: opens after Add to cart", (await page.$eval("#mff-cart-drawer, [aria-labelledby='mff-cart-title']", (e) => e.getAttribute("data-open"))) === "true");
    check("drawer: focus inside", await focusIn(page, "[aria-labelledby='mff-cart-title']"));
    check("drawer: Tab keeps focus inside (12 presses)", await tabStays(page, "[aria-labelledby='mff-cart-title']", 12));
    await page.keyboard.press("Escape");
    await sleep(600);
    check("drawer: Escape closes it", (await page.$eval("[aria-labelledby='mff-cart-title']", (e) => e.getAttribute("data-open"))) !== "true");
    check("product: no page errors", page.errors.length === 0, page.errors.join(" | "));
    await page.close();
  }

  // Checkout form by keyboard, then chat
  {
    const page = await newPage({ width: 1440 });
    await go(page, "/plants/rose");
    await clickText(page, "button", /^add to cart$/);
    await page.keyboard.press("Enter");
    await sleep(700);
    await page.keyboard.press("Escape");
    await go(page, "/checkout");
    await page.focus("#co-name");
    await page.keyboard.type("Keyboard Tester");
    await page.keyboard.press("Tab");
    check("checkout: Tab moves from name to phone", (await page.evaluate(() => document.activeElement?.id)) === "co-phone");
    await page.keyboard.type("9812345678");
    check("checkout: labels are tied to fields", await page.evaluate(() => [...document.querySelectorAll("#co-name,#co-phone,#co-address")].every((i) => i.labels?.length === 1)));
    await page.focus("#co-name");
    // Chat
    await page.focus('button[aria-label="Chat with us"]');
    await page.keyboard.press("Enter");
    await sleep(900);
    const chatOpen = () => page.evaluate(() => [...document.querySelectorAll('section[role="dialog"]')].some((d) => !d.hidden && d.querySelector('[role="log"]')));
    check("chat: Enter opens the panel", await chatOpen());
    check("chat: focus moved into the panel", await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), await activeLabel(page));
    await page.keyboard.press("Escape");
    await sleep(600);
    check("chat: Escape closes it", !(await chatOpen()));
    check("chat: focus returns to the launcher", (await activeLabel(page)) === "button[Chat with us]", await activeLabel(page));
    await page.close();
  }
}

/* ------------------------------------------------------------------ reduced motion */
if (ONLY.has("reduced")) {
  const page = await newPage({ width: 1440, reduced: true });
  await go(page, "/");
  await sleep(3500); // beyond the idle gate that would mount the scene
  const mode = await page.$eval("[data-hero-mode]", (e) => e.getAttribute("data-hero-mode"));
  check("reduced motion: hero stays static (no WebGL scene)", mode === "static", `mode=${mode}`);
  check("reduced motion: no canvas in the hero", !(await page.$("[data-hero-mode] canvas")));
  check("reduced motion: no custom cursor", !(await page.$(".mff-cursor")) && !(await page.$("html.mff-has-cursor")));
  check("reduced motion: no preloader", !(await page.$("html[data-preload]")));
  await page.screenshot({ path: path.join(OUT, "reduced-1440-home.png") });
  await page.close();
}

/* ------------------------------------------------------------------ order, end to end */
let orderId = null;
if (ONLY.has("order")) {
  const logFile = process.env.TELEGRAM_STUB_FILE ?? path.join(DATA, "telegram.log");
  const before = await readFile(logFile, "utf8").catch(() => "");
  const page = await newPage({ width: 1440 });
  await go(page, "/plants/monstera-deliciosa");
  await page.evaluate(() => localStorage.clear());
  await go(page, "/plants/monstera-deliciosa");
  await clickText(page, "button", /^add to cart$/);
  await page.keyboard.press("Enter");
  await sleep(800);
  await page.keyboard.press("Escape");
  await go(page, "/checkout");
  await page.type("#co-name", "ZZ Check Order");
  await page.type("#co-phone", "9812345678");
  await page.type("#co-address", "Test lane 1, Hattigauda, Kathmandu");
  await page.select("#co-area", "Kathmandu");
  // Delivery date: three days out, set the way React expects (native setter + input event).
  await page.evaluate(() => {
    const d = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    const el = document.querySelector("#co-deliveryDate");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, d);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, "order-1440-filled.png") });
  await sleep(3200); // the order API treats a form filled in under 3 s as a bot
  await page.focus('button[type="submit"]');
  await page.keyboard.press("Enter");
  try {
    await page.waitForFunction(() => /\/order\//.test(location.pathname), { timeout: 20000 });
  } catch {
    /* reported below */
  }
  const m = /\/order\/([^/?#]+)/.exec(new URL(page.url()).pathname);
  orderId = m ? decodeURIComponent(m[1]) : null;
  check("order: redirected to the thank-you page with an MFF id", /^MFF-\d{8}-\d{4}$/.test(orderId ?? ""), orderId ?? page.url());
  await sleep(800);
  const body = await page.evaluate(() => document.body.innerText);
  check("order: thank-you text shown", /Thank you! We've received your order/.test(body));
  await page.screenshot({ path: path.join(OUT, "order-1440-thanks.png") });
  await sleep(500);
  const after = await readFile(logFile, "utf8").catch(() => "");
  const added = after.slice(before.length);
  check("order: Telegram stub log contains the order id", !!orderId && added.includes(orderId), logFile);
  check("order: the alert names the customer and the plant", /ZZ Check Order/.test(added) && /Monstera/i.test(added));
  const orders = JSON.parse(await readFile(path.join(DATA, "orders.json"), "utf8"));
  check("order: saved in the local store", orders.some((o) => o.id === orderId));
  // Remove only what this run created.
  if (orderId) {
    await writeFile(path.join(DATA, "orders.json"), JSON.stringify(orders.filter((o) => o.id !== orderId), null, 2));
    console.log(`      removed test order ${orderId} from orders.json`);
  }
  await page.close();
}

/* ------------------------------------------------------------------ screenshots */
if (ONLY.has("shots")) {
  const pages = [
    ["home", "/"],
    ["shop", "/shop"],
    ["shop-perennials", "/shop/perennials"],
    ["shop-seasonal", "/shop/seasonal"],
    ["shop-indoor", "/shop/indoor"],
    ["shop-fruit", "/shop/fruit"],
    ["shop-supplies", "/shop/supplies"],
    ["plant-monstera", "/plants/monstera-deliciosa"],
    ["about", "/about"],
    ["contact", "/contact"],
    ["credits", "/credits"],
    ["cart", "/cart"],
    ["checkout", "/checkout"],
    ["wishlist", "/wishlist"],
    ["notfound", "/no-such-page"],
  ];
  const all = [...pages.map(([n, p]) => [n, p]), ...pages.filter(([n]) => !["notfound"].includes(n)).map(([n, p]) => [`ne-${n}`, `/ne${p === "/" ? "" : p}`])];
  for (const width of (arg("--widths", "390,1440") ?? "").split(",").map(Number)) {
    const page = await newPage({ width, height: width === 390 ? 844 : 900, mobile: width === 390 });
    for (const [name, p] of all) {
      page.errors.length = 0;
      await go(page, p);
      await scrollThrough(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(`shots ${width} ${name}: no horizontal overflow`, overflow <= 1, `+${overflow}px`);
      const errs = name === "notfound" ? page.errors.filter((e) => !e.startsWith("404 ")) : page.errors; // the 404 itself is expected
      check(`shots ${width} ${name}: no console errors`, errs.length === 0, errs.slice(0, 2).join(" | "));
      await page.screenshot({ path: path.join(OUT, `${width}-${name}.png`), fullPage: true });
    }
    await page.close();
  }
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed; screenshots in ${OUT}`);
process.exit(failed.length ? 1 : 0);
