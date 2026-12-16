// Writes public/img/products/<slug>-og.jpg (1200x630 cover crop of <slug>-1600.webp) for every
// seeded product photo that lacks one. Plant pages use it as their share image (see seo/metadata.ts);
// photos uploaded in the admin get theirs from the browser instead.
// Usage: node scripts/og-crops.mjs [--force]
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const DIR = path.resolve(import.meta.dirname, "../public/img/products");
const force = process.argv.includes("--force");
let made = 0;
for (const f of (await fs.readdir(DIR)).filter((f) => f.endsWith("-1600.webp"))) {
  const out = path.join(DIR, f.replace(/-1600\.webp$/, "-og.jpg"));
  if (!force && (await fs.stat(out).catch(() => null))) continue;
  await sharp(path.join(DIR, f)).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
  made++;
}
console.log(`og-crops: wrote ${made} file(s)`);
