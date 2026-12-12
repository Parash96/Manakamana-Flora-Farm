// Fetch product photos from Wikimedia Commons and process them with sharp.
// Usage: node scripts/images.mjs [--force] [--only slug,slug]
// Writes public/img/products/<slug>-{480,960,1600}.webp and src/data/seed/images.json.
// To override a photo, set `imageFile: "File:Some name.jpg"` (or change imageQuery) in
// src/data/seed/plants.ts or supplies.ts, then re-run with --only <slug>.
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PLANTS } from "../src/data/seed/plants.ts";
import { SUPPLIES } from "../src/data/seed/supplies.ts";
import { slugify } from "../src/data/seed/index.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "public/img/products");
const JSON_PATH = path.join(ROOT, "src/data/seed/images.json");
const UA = "FloraFarmSeed/1.0 (local build script)";
const API = "https://commons.wikimedia.org/w/api.php";
const WIDTHS = [480, 960, 1600];
const MIN_WIDTH = 1600;

const args = process.argv.slice(2);
const force = args.includes("--force");
const onlyArg = args.indexOf("--only");
const only = onlyArg >= 0 ? new Set(args[onlyArg + 1].split(",")) : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.json();
  }
  throw new Error("too many retries");
}

async function getBuffer(url) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status === 429 || res.status >= 500) { await sleep(6000 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error("too many retries");
}

const strip = (s) => (s ?? "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();

/** Reduce a Commons "Artist" blurb to a plain name: no emails, URLs, notes or contact requests. */
export function cleanAuthor(raw) {
  let a = String(raw ?? "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\(?www\.[^\s)]+\)?/g, "")
    .replace(/^(this photo was taken by|photo by( and)?|taken by|by)\s+/i, "")
    .replace(/\(c\)\s*\d{4}\s*/gi, "")
    .replace(/\s+(at|from)\s.*$/i, "")
    .replace(/(\.(?=\s+(Feel|Please|Location|Photo|This|All|Licen|Taken))|,|;| - |Feel free|Please).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (a.length > 60) a = a.slice(0, 60).replace(/\s\S*$/, "");
  return a || "Unknown";
}

function licenceOk(name) {
  const n = (name ?? "").trim();
  if (/\b(NC|ND)\b/i.test(n)) return false;
  return /^(CC0|CC-?0|Public domain|PD\b|PDM|CC BY(-SA)?(\s|$|-)|Attribution)/i.test(n) && !/GFDL$/i.test(n);
}

const IMAGE_PROPS = { prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1920" };

function accept(page) {
  const ii = page.imageinfo?.[0];
  if (!ii) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(ii.mime)) return null;
  if (ii.width < MIN_WIDTH) return null;
  const ratio = ii.width / ii.height;
  if (ratio < 0.5 || ratio > 2.6) return null;
  const md = ii.extmetadata ?? {};
  const license = strip(md.LicenseShortName?.value);
  if (!licenceOk(license)) return null;
  return {
    title: page.title,
    author: cleanAuthor(strip(md.Artist?.value)),
    license,
    licenseUrl: md.LicenseUrl?.value ?? "",
    source: ii.descriptionurl,
    width: ii.width,
    thumb: ii.thumburl || ii.url,
  };
}

async function findImage(item) {
  if (item.imageFile) {
    const j = await getJson({ action: "query", titles: item.imageFile, ...IMAGE_PROPS });
    const c = j.query?.pages?.[0] && accept(j.query.pages[0]);
    if (!c) throw new Error(`pinned file rejected (licence/size): ${item.imageFile}`);
    return c;
  }
  const j = await getJson({
    action: "query", generator: "search", gsrnamespace: "6", gsrlimit: "30",
    gsrsearch: `${item.imageQuery} filetype:bitmap`, ...IMAGE_PROPS,
  });
  const pages = (j.query?.pages ?? []).sort((a, b) => a.index - b.index);
  for (const p of pages) {
    const c = accept(p);
    if (c) return c;
  }
  throw new Error(`no acceptable image for "${item.imageQuery}"`);
}

async function main() {
  await fs.mkdir(OUT, { recursive: true });
  const records = JSON.parse(await fs.readFile(JSON_PATH, "utf8").catch(() => "{}"));
  for (const r of Object.values(records)) r.author = cleanAuthor(r.author);
  const items = [...PLANTS, ...SUPPLIES].map((x) => ({ ...x, slug: slugify(x.name) }));
  for (const item of items) {
    if (only && !only.has(item.slug)) continue;
    const exists = await fs.access(path.join(OUT, `${item.slug}-1600.webp`)).then(() => true, () => false);
    if (exists && records[item.slug] && !force && !only) { continue; }
    try {
      const c = await findImage(item);
      const buf = await getBuffer(c.thumb);
      const img = sharp(buf).rotate();
      for (const w of WIDTHS) {
        await img.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 72 }).toFile(path.join(OUT, `${item.slug}-${w}.webp`));
      }
      const blur = await img.clone().resize({ width: 16 }).webp({ quality: 40 }).toBuffer();
      records[item.slug] = {
        title: c.title, author: c.author, license: c.license, licenseUrl: c.licenseUrl, source: c.source,
        blur: `data:image/webp;base64,${blur.toString("base64")}`,
      };
      console.log(`ok   ${item.slug}: ${c.title} (${c.license}, ${c.width}px)`);
    } catch (e) {
      console.error(`FAIL ${item.slug}: ${e.message}`);
    }
    await fs.writeFile(JSON_PATH, JSON.stringify(records, null, 2) + "\n");
    await sleep(2500);
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main();
