// Writes the seed catalog and default settings into the local JSON store (.data/ or $DATA_DIR).
import { promises as fs } from "node:fs";
import path from "node:path";
import { buildSeedProducts } from "../src/data/seed/index.ts";
import { siteFallback } from "../src/config/site.ts";

const dir = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
const settings = {
  whatsapp: siteFallback.whatsapp, phone: siteFallback.phone, email: siteFallback.email,
  address: siteFallback.location, mapQuery: siteFallback.mapUrl || siteFallback.location,
  hours: { en: siteFallback.hours, ne: siteFallback.hours },
  social: { facebook: siteFallback.facebook, instagram: siteFallback.instagram, tiktok: siteFallback.tiktok },
  faq: [], offer: { enabled: false, text: { en: "", ne: "" } }, testimonials: [],
};
await fs.mkdir(dir, { recursive: true });
const products = buildSeedProducts();
await fs.writeFile(path.join(dir, "products.json"), JSON.stringify(products, null, 2));
await fs.writeFile(path.join(dir, "settings.json"), JSON.stringify(settings, null, 2));
for (const f of ["orders.json", "leads.json"]) {
  await fs.writeFile(path.join(dir, f), "[]", { flag: "wx" }).catch(() => {});
}
console.log(`Seeded ${products.length} products into ${dir}`);
