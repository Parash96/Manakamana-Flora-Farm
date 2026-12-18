// Generates public/logo.svg, src/app/icon.svg and public/og-base.png.
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const LEAF = "#7BC67B";
const CREAM = "#F4F1E8";
const BASE = "#0F1A14";

// Leaf mark in a 64x64 box: a leaf with a midrib and a small stem.
const mark = (leaf = LEAF, vein = BASE) => `
  <path d="M32 6C48 14 56 28 50 42C46 52 38 57 32 58C26 57 18 52 14 42C8 28 16 14 32 6Z" fill="${leaf}"/>
  <path d="M32 58V24M32 46L24 38M32 38L40 30M32 30L25 24" stroke="${vein}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 72" width="420" height="72" role="img" aria-label="Plant House Manakamana Nursery">
  <g transform="translate(4 4)">${mark()}</g>
  <text x="84" y="35" font-family="Fraunces, 'Playfair Display', Georgia, serif" font-size="30" font-weight="600" fill="${CREAM}">Manakamana</text>
  <text x="84" y="60" font-family="Inter, system-ui, sans-serif" font-size="15" letter-spacing="3.5" fill="${LEAF}">PLANT HOUSE NURSERY</text>
</svg>
`;

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${BASE}"/>
  <g transform="translate(8 8) scale(0.75)">${mark()}</g>
</svg>
`;

await fs.writeFile(path.join(ROOT, "public/logo.svg"), logo);
await fs.writeFile(path.join(ROOT, "src/app/icon.svg"), icon);

// OG image: logo centred on dark base. Text rendered via system fonts (serif fallback).
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${BASE}"/>
  <circle cx="1020" cy="110" r="260" fill="${LEAF}" opacity="0.06"/>
  <circle cx="140" cy="560" r="200" fill="#C9734A" opacity="0.07"/>
  <g transform="translate(486 130) scale(3.5)">${mark()}</g>
  <text x="600" y="440" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="58" font-weight="700" fill="${CREAM}">Plant House Manakamana Nursery</text>
  <text x="600" y="505" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="28" letter-spacing="6" fill="${LEAF}">CHAUTHE, POKHARA</text>
</svg>`;
await sharp(Buffer.from(og)).png().toFile(path.join(ROOT, "public/og-base.png"));
console.log("logo, icon and og-base written");
