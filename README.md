# Manakamana Flora Farm: online plant shop

A bilingual (English / Nepali) plant shop for a nursery in Hattigauda, Kathmandu. Next.js 16 (App Router), React 19, Tailwind 4, GSAP, Lenis and React Three Fiber for the motion, Supabase for data in production, Telegram for order alerts.

The owner's step-by-step guide to going live is [DEPLOY.md](DEPLOY.md); what the owner has to provide is in [OWNER-CHECKLIST.md](OWNER-CHECKLIST.md).

## Run it locally

You need Node 22.18 or newer (the seed scripts import `.ts` files directly, which needs Node's built-in type stripping). No accounts, Docker or database are needed: locally the shop stores everything in JSON files in `.data/` and uploads in `public/uploads/`.

```bash
npm ci
npm run seed          # writes the starter catalog (plants and supplies) and default settings into .data/
npm run dev           # http://localhost:3000
```

English pages have no URL prefix (`/shop`); Nepali pages live under `/ne` (`/ne/shop`).

Production build: `npm run build && npm start`.

## The admin

Open **/admin**. It needs two environment variables, which you can put in `.env.local` (see `.env.example`):

```bash
npm run hash-password -- 'choose-a-long-password'   # prints a value for ADMIN_PASSWORD_HASH
openssl rand -base64 48                             # a value for SESSION_SECRET
```

The hash contains `$` characters. In `.env.local` write each one as `\$`, otherwise Next.js expands it; in Vercel's settings paste it as it is.

Logging out only clears the cookie in that browser. A stolen session cookie keeps working until it expires (7 days), so to sign everyone out, change `SESSION_SECRET`.

## Environment variables

| Name | Needed for | Notes |
|---|---|---|
| `DATA_STORE` | always | `local` (default) or `supabase` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | `supabase` | server-only; the browser never talks to Supabase |
| `ADMIN_PASSWORD_HASH`, `SESSION_SECRET` | admin | see above |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | order and chat alerts | without them the alert is marked unsent in admin |
| `SITE_URL` | canonical URLs, sitemap, social cards | no trailing slash; default `http://localhost:3000` |
| `TELEGRAM_STUB_FILE` | development only | when set, alerts are appended to this file instead of being sent (e.g. `.data/telegram.log`). Ignored when `NODE_ENV=production` or on Vercel, so use it with `npm run dev`, not `npm start`. Never set it on Vercel |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` / `npm run test:run` | Vitest (watch / once) |
| `npm run seed` | reset `.data/` to the starter catalog and default settings |
| `npm run seed:supabase` | put the starter catalog and default settings into Supabase (keeps existing rows; `-- --force` overwrites) |
| `npm run hash-password -- <pw>` | value for `ADMIN_PASSWORD_HASH` |
| `npm run images` | rebuild the product photo variants from `src/data/seed/images.json` |
| `npm run logo` | rebuild `public/logo.svg` |
| `scripts/dev/lighthouse.sh <url> <out-dir> [name]` | Lighthouse, mobile |
| `scripts/dev/checks.mjs` | headless-Chrome checks and screenshots (see the file header) |
| `scripts/dev/hero-still.mjs` | re-render the home hero's still image |

The browser scripts use `puppeteer-core`, which is not a project dependency: set `PUPPETEER_CORE=/path/to/node_modules/puppeteer-core`. They run Chrome headless.

## How it is put together

- `src/app/[lang]/…` public pages; `src/app/admin/…` the owner's admin; `src/app/api/…` order, lead, upload and health routes.
- `src/proxy.ts` gates `/admin` and rewrites unprefixed URLs to `/en/…`.
- `src/data/` the `DataStore` interface with a local (JSON files) and a Supabase implementation; `src/data/seed/` the starter catalog and photo credits.
- `src/i18n/dict.ts` every UI string in English and Nepali; `t(key, lang)`.
- `src/seo/` metadata (canonical, hreflang), JSON-LD. `src/app/sitemap.ts`, `src/app/robots.ts`, and a per-plant social card in `src/app/[lang]/plants/[slug]/opengraph-image.tsx`.
- Business details (phone, WhatsApp, hours, social links, FAQ, offer banner, testimonials) are edited in admin, not in code. Fallbacks are in `src/config/site.ts`.
