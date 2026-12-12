// Compose all 480px product images with labels into contact sheets for visual review.
// Usage: node scripts/dev/contact-sheet.mjs  -> writes .data/contact-sheet-N.png (not committed)
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DIR = path.join(ROOT, "public/img/products");
const OUT = path.join(ROOT, ".data");
const COLS = 6, ROWS = 5, CW = 240, CH = 300, LABEL = 28; // 4:5 cards, centre-cropped as the site will show them

const files = (await fs.readdir(DIR)).filter((f) => f.endsWith("-480.webp")).sort();
await fs.mkdir(OUT, { recursive: true });
const per = COLS * ROWS;
for (let s = 0; s * per < files.length; s++) {
  const chunk = files.slice(s * per, (s + 1) * per);
  const layers = [];
  for (let i = 0; i < chunk.length; i++) {
    const slug = chunk[i].replace("-480.webp", "");
    const x = (i % COLS) * CW, y = Math.floor(i / COLS) * (CH + LABEL);
    layers.push({ input: await sharp(path.join(DIR, chunk[i])).resize(CW - 4, CH - 4, { fit: "cover" }).png().toBuffer(), left: x + 2, top: y + 2 });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="${LABEL}"><rect width="100%" height="100%" fill="#111"/><text x="6" y="19" font-family="Helvetica, Arial" font-size="15" fill="#fff">${slug}</text></svg>`;
    layers.push({ input: Buffer.from(svg), left: x, top: y + CH });
  }
  const file = path.join(OUT, `contact-sheet-${s + 1}.png`);
  await sharp({ create: { width: COLS * CW, height: ROWS * (CH + LABEL), channels: 3, background: "#222" } }).composite(layers).png().toFile(file);
  console.log(file);
}
