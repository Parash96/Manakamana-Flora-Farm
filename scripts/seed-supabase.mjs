// Seeds the Supabase project with the starter catalog and default settings.
// Needs SUPABASE_URL and SUPABASE_SERVICE_KEY in the environment (or .env.local via --env-file).
//   npm run seed:supabase            -> adds what is missing, never overwrites existing rows
//   npm run seed:supabase -- --force -> resets products and settings to the starter data
import { createClient } from "@supabase/supabase-js";
import { seedSupabase } from "../src/data/seedSupabase.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_KEY first (see DEPLOY.md, step 2).");
  process.exit(1);
}
const force = process.argv.includes("--force");
if (force) {
  console.warn("WARNING: --force overwrites ALL products and the settings in Supabase with the starter data.");
  console.warn("Prices, stock, photos and settings you changed in admin will be lost. Press Ctrl+C within 5 seconds to cancel.");
  await new Promise((r) => setTimeout(r, 5000));
}
const db = createClient(url, key, { auth: { persistSession: false } });
try {
  const r = await seedSupabase(db, { force });
  console.log(`Seeded ${r.products} products and the default settings${force ? " (overwrote existing rows)" : " (existing rows kept)"}.`);
} catch (e) {
  console.error(`Seeding failed: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
