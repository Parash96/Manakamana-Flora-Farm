# Manakamana Flora Farm Shop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Manakamana Flora Farm online plant shop: catalog with four pot/bag options per plant, cart, WhatsApp + Telegram ordering, chat with lead capture, an owner admin page, and an activetheory-inspired botanical design, running locally and ready to deploy.

**Architecture:**
- Next.js App Router renders every public page on the server from a `DataStore`. The store is `local` (JSON files) in development and tests, and `supabase` in production. Admin changes call `revalidatePath`, so prices and stock are live at once.
- All writes go through route handlers or server actions with the service key. They validate with Zod, re-price from the store, save, and alert the owner on Telegram.
- Motion is layered on the client: Lenis, GSAP ScrollTrigger, a lazy React Three Fiber hero with a static fallback, a cursor, and page transitions. It never blocks the first paint.

**Tech Stack:** Node 26 (`~/.local/node/bin`), Next 16.5, React 19.3, TypeScript, Tailwind CSS 4.3, GSAP 3.15 + ScrollTrigger, Lenis 1.3, three 0.187 + @react-three/fiber 9.8 + @react-three/drei 10.7, Zod 4.6, jose 6.3, @supabase/supabase-js 2.120, sharp 0.35, Vitest 5 + Testing Library 16 + jsdom, puppeteer-core (installed Chrome), Lighthouse CLI.

**Spec:** `docs/superpowers/specs/2026-12-13-flora-farm-shop-design.md` (owner decisions D1–D13 in §2 and builder calls in §13a win over Appendix A).

## Global Constraints

- Every shell command prefixes `export PATH="$HOME/.local/node/bin:$PATH"`. There is no Docker and no Homebrew.
- Palette `#0F1A14` base, `#7BC67B` leaf, `#F4F1E8` cream, `#C9734A` terracotta. Fonts: Fraunces (headings), Inter (body), Mukta (Devanagari), all self-hosted woff2.
- Plant options are exactly `pot-small`, `pot-big`, `bag-small`, `bag-big-7in`:
  - EN labels: "Small pot", "Big pot", "Small grow bag", "Big grow bag (7 inch)";
  - NE labels: "सानो गमला", "ठूलो गमला", "सानो प्लास्टिक झोला", "ठूलो प्लास्टिक झोला (७ इन्च)".
- Reference price multipliers from the plant base price: bag-small ×1.0, bag-big-7in ×1.4, pot-small ×1.8, pot-big ×2.6, rounded to the nearest Rs 10. `priceIsReference: true` until the owner saves a price.
- Money format: EN `Rs. 1,250`; NE `रु. १,२५०` (Devanagari digits, lakh grouping, no Intl, as in Agritech's `formatNumber`).
- Delivery is never a number. Use "Delivery charges apply according to distance — we'll confirm." with NE `दूरीअनुसार डेलिभरी शुल्क लाग्छ — हामी पुष्टि गर्नेछौं।` In messages: `Delivery: by distance (to be confirmed)`.
- Order ID: `MFF-YYYYMMDD-NNNN` (Nepal date, UTC+5:45; NNNN is a per-day sequence, zero-padded). The offline fallback is `MFF-YYYYMMDD-T` + 4 random `[A-Z0-9]`.
- Category slugs: `perennials`, `seasonal` (sub `winter`/`summer`), `indoor`, `fruit`, `supplies`.
- Brief copy verbatim:
  - hero "Grow Something Beautiful" and "Perennials, seasonal flowers, ornamentals & fruit plants — nurtured in Hattigauda, Kathmandu.";
  - CTAs "Shop Plants" / "Visit the Nursery";
  - chat greeting "Namaste 🙏 Welcome to Manakamana Flora Farm! 🌿 How can we help you today?";
  - thank-you "Thank you! We've received your order and will contact you shortly to confirm.";
  - footer "© 2026 Manakamana Flora Farm, Hattigauda, Kathmandu".
- No invented business facts or testimonials. Testimonials stay hidden while empty.
- The browser never talks to Supabase. The service key, `ADMIN_PASSWORD_HASH`, `SESSION_SECRET`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are server-only env vars.
- Browser checks run Chrome **headless with real GPU** (`headless:'new'`, `--ignore-gpu-blocklist --use-angle=metal`). Never pop up windows on the owner's screen.
- Lighthouse mobile: performance ≥ 85 (aim 90) on `/`, `/shop`, a product page and `/ne/`; accessibility, best practices and SEO ≥ 90.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on branch `build-shop`.

## Review Focus

1. **Stale cart versus a changed price or stock.** A cart saved yesterday at an old price, or with an option since marked out of stock, must not order at the old price or order an unavailable option. The server re-prices and rejects with a clear per-line message. → tests in Tasks 5 and 10.
2. **Admin session and spam edges.** A forged or expired cookie, repeated wrong passwords, honeypot-filled forms and bursts of orders must not reach admin data or flood Telegram. → tests in Tasks 5 and 6.
3. **Order IDs.** Two orders saved at the same moment, and orders on either side of Nepal midnight (18:15 UTC), get unique, correctly dated IDs. → test in Task 2.
4. **WhatsApp text with Nepali script, `&`, `#`, emoji and newlines** arrives intact. A blank WhatsApp number hides hand-off buttons without breaking checkout. → tests in Tasks 4 and 10.
5. **Owner edits mid-session.** If the owner changes the WhatsApp number or marks a plant out of stock while a visitor has the page open, the next order or page load uses the new value, and the product page cannot add a disabled option. → tests in Tasks 6 and 9.

---

## File map

```
src/app/[lang]/(site)/…        public pages (en | ne), layout with header/footer/cart/chat
src/app/admin/…                admin pages (English only)
src/app/api/{orders,leads,health,admin/upload}/route.ts
src/middleware.ts              / → /en rewrite, /admin auth gate
src/config/site.ts             fallbacks for business settings
src/i18n/{dict.ts,t.ts,formatNumber.ts}
src/lib/{money.ts,phone.ts,orderId.ts,whatsapp.ts,orderMessage.ts,telegram.ts,rateLimit.ts,auth.ts}
src/data/{types.ts,schemas.ts,store.ts,localStore.ts,supabaseStore.ts,seed/*.ts}
src/cart/{cartStore.ts,useCart.ts,reprice.ts}
src/chat/{machine.ts,faq.ts,ChatWidget.tsx}
src/motion/{Lenis.tsx,Reveal.tsx,Cursor.tsx,PageTransition.tsx,Preloader.tsx}
src/hero/{Hero.tsx,Scene.tsx,capabilities.ts}
src/components/…               UI pieces
supabase/migrations/0001_init.sql
scripts/{images.mjs,logo.mjs,hash-password.mjs,dev/*.mjs}
```

---

### Task 1: Project scaffold, tokens, i18n and formatting

**Files:**
- Create: the Next app (`create-next-app` with TS, App Router, Tailwind, src dir, no ESLint prompt), `vitest.config.ts`, `vitest.setup.ts`, `src/styles/globals.css` (Tailwind `@theme` tokens + font faces), `public/fonts/*`, `src/config/site.ts`, `src/i18n/dict.ts`, `src/i18n/t.ts`, `src/i18n/formatNumber.ts`, `src/lib/money.ts`, `src/lib/phone.ts`, `.gitignore` (+ `.data/`, `public/uploads/`, `.superpowers`, `.taste-skill`), `.env.example`
- Test: `src/__tests__/format.test.ts`, `src/__tests__/phone.test.ts`, `src/__tests__/i18n.test.ts`

**Interfaces:**
- Produces:
  - `type Lang = 'en'|'ne'`; `t(key: DictKey, lang: Lang, vars?: Record<string,string|number>): string`;
  - `formatNumber(n:number, lang:Lang): string`; `formatNpr(n:number, lang:Lang): string`;
  - `normalizeNepalPhone(s:string): string|null` (mobile → `+977XXXXXXXXXX`, landline digits ≥ 7 kept, Devanagari digits accepted);
  - `toWhatsAppNumber(s:string): string|null` (mobile only → `977XXXXXXXXXX`);
  - `siteFallback` (name, location "Hattigauda, Kathmandu, Nepal", all contact fields `''`).

- [ ] **Step 1: Scaffold.** Create a branch `build-shop`. The folder already holds `docs/`, so scaffold into a scratch folder and copy the files in. Use `npx create-next-app@16.5.1 <scratch> --ts --app --tailwind --src-dir --import-alias "@/*" --use-npm --no-eslint`, then add vitest, jsdom, @testing-library/react, jest-dom and user-event. Add scripts `test`, `test:run`.
- [ ] **Step 2: Failing tests.**
  - `formatNpr(1250,'en')==='Rs. 1,250'`; `formatNpr(1250,'ne')==='रु. १,२५०'`; `formatNpr(700000,'ne')==='रु. ७,००,०००'`.
  - `normalizeNepalPhone('9801069699')==='+9779801069699'`, also for `'+977 980-1069699'`, `'00977 9801069699'` and `'९८०१०६९६९९'`.
  - `normalizeNepalPhone('123')===null`.
  - `toWhatsAppNumber('01-4123456')===null`.
  - `t('nav.shop','ne')` is non-empty and differs from EN.
  - Every key in `dict.en` exists in `dict.ne`.
- [ ] **Step 3: Run.** Expected: FAIL (modules missing).
- [ ] **Step 4: Implement.**
  - Tokens and fonts in `globals.css`.
  - `dict.ts` holds every UI string used by later tasks, grouped `nav.*`, `cat.*`, `opt.*`, `cart.*`, `checkout.*`, `chat.*`, `footer.*`, `common.*`. Later tasks add keys here.
- [ ] **Step 5: Run.** Expected: PASS. `npm run build` succeeds.
- [ ] **Step 6: Commit** `chore: scaffold next app, tokens, i18n and formatting`.

### Task 2: Data layer (types, schemas, DataStore, local + Supabase, order IDs)

**Files:**
- Create: `src/data/types.ts`, `src/data/schemas.ts`, `src/data/store.ts`, `src/data/localStore.ts`, `src/data/supabaseStore.ts`, `src/lib/orderId.ts`, `supabase/migrations/0001_init.sql`
- Test: `src/__tests__/store.contract.test.ts` (runs against `localStore` in a temp dir), `src/__tests__/orderId.test.ts`, `src/__tests__/supabaseStore.test.ts` (mocked client)

**Interfaces:**
- Produces:
  - Types `Product`, `ProductOption {key:string; label:{en:string;ne:string}; price:number; inStock:boolean}`, `Order`, `OrderItem`, `Lead`, `Settings` exactly as spec §8.1–8.4.
  - `Settings` includes `whatsapp, phone, email, address, mapQuery, hours{en,ne}, social{facebook,instagram,tiktok}, faq: FaqEntry[], offer{enabled, text{en,ne}}, testimonials[]`.
  - `interface DataStore`:
    - `listProducts(filter?)`, `getProduct(slug)`, `upsertProduct(p)`, `deleteProduct(id)`, `setStock(id, optionKey|null, inStock)`;
    - `createOrder(o: Omit<Order,'id'|'createdAt'>, now: Date): Promise<Order>`, `listOrders()`, `setOrderStatus(id,status)`, `markTelegram(kind,id,sent)`;
    - `createLead(l)`, `listLeads()`, `setLeadStatus(id,status)`;
    - `getSettings()`, `saveSettings(s)`;
    - `hit(bucket:string, limit:number, windowMs:number, now:Date): Promise<boolean>` (rate limit, true = allowed).
  - `getStore(): DataStore` (env `DATA_STORE=local|supabase`, default `local`, dir `.data/`).
  - `orderIdFor(date: Date, seq: number): string`; `nepalDateKey(date: Date): string` (YYYYMMDD in UTC+5:45).

- [ ] **Step 1: Failing tests.**
  - `nepalDateKey(new Date('2026-12-13T18:14:00Z'))==='20261213'` and `('2026-12-13T18:15:00Z')==='20261214'`.
  - `orderIdFor(…, 42)` ends with `-0042`.
  - Contract: 20 concurrent `createOrder` calls give 20 distinct IDs with sequence 1..20.
  - `setStock(id,'pot-big',false)` only changes that option.
  - `setStock(id,null,false)` sets `inStock=false`.
  - `hit` allows 5 then denies the 6th within the window.
  - Settings round-trip.
  - Zod rejects an option key outside the four for a plant (non-supplies) product.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `localStore` serialises writes through an in-process promise queue and an atomic file write (`.tmp` + rename).
  - `supabaseStore` maps to tables `products`, `orders`, `leads`, `settings` (single row), `order_seq(day text primary key, n int)` with an `next_order_seq(day)` SQL function (`insert … on conflict do update set n = n+1 returning n`), and `rate_hits`.
  - RLS is enabled with no anon policies.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: data layer with local and supabase stores`.

### Task 3: Catalog seed, logo and images

**Files:**
- Create: `src/data/seed/plants.ts` (all 60 plants of brief §3 A–D, each with `name, localName, scientificName, category, subcategory, shortDescription, description, care, basePrice, imageQuery`), `src/data/seed/supplies.ts` (spec §13a.3 items with options and prices), `src/data/seed/index.ts` (`buildSeedProducts(): Product[]`, which applies the multipliers), `scripts/seed-local.mjs`, `scripts/images.mjs` (Wikimedia Commons search → fetch → sharp WebP 480/960/1600 + blur → `public/img/products/<slug>-<w>.webp`, `src/data/seed/images.json` with alt + credit), `scripts/logo.mjs` (leaf + wordmark SVG → `public/logo.svg`, `src/app/icon.svg`, `public/og-base.png`), `IMAGES-TO-REPLACE.md`
- Test: `src/__tests__/seed.test.ts`

**Interfaces:**
- Consumes: Task 2 types and schemas.
- Produces:
  - `buildSeedProducts()`;
  - `npm run seed` (writes `.data/` with products, settings fallback, empty orders and leads);
  - images at `/img/products/<slug>-{480,960,1600}.webp`.

- [ ] **Step 1: Failing tests.**
  - Every brief name appears: Bougainvillea … Persimmon, 60 plants.
  - Every plant has exactly the four option keys, with prices equal to `round10(base×mult)`.
  - All products pass Zod; `priceIsReference===true`; slugs unique.
  - Every product has ≥ 1 image with non-empty `alt`.
  - Featured count is between 6 and 10.
  - Exactly one `plantOfTheMonth`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Write the seed data.**
  - Base prices (Rs):
    - indoor 450–1,400 (Monstera 1,400, snake plant 650, money plant 300);
    - perennials 250–600;
    - seasonal 60–150 per plant;
    - fruit saplings 400–1,200;
    - bonsai 2,500.
  - Local names in Nepali for all.
  - Descriptions contain plant facts only.
- [ ] **Step 4: Run `node scripts/images.mjs`.**
  - It picks the top Commons result per `imageQuery` whose licence allows commercial use (CC0, CC BY, CC BY-SA, PD) and is ≥ 1600 px wide.
  - It records title, author, licence and URL.
  - Review the contact sheet (`scripts/dev/contact-sheet.mjs`) and replace mismatches by editing `imageQuery`.
- [ ] **Step 5: Run.** Expected: PASS. Commit `feat: catalog seed, logo and product photos`.

### Task 4: Cart, pricing and messages (pure logic)

**Files:**
- Create: `src/cart/cartStore.ts`, `src/cart/reprice.ts`, `src/lib/orderMessage.ts`, `src/lib/whatsapp.ts`, `src/lib/telegram.ts`
- Test: `src/__tests__/cart.test.ts`, `src/__tests__/message.test.ts`, `src/__tests__/telegram.test.ts`

**Interfaces:**
- Produces:
  - `type CartLine = {productId:string; slug:string; optionKey:string; qty:number; unitPrice:number}`.
  - `cartStore`: `load(): CartLine[]` (key `mff-cart`, `{v:1, lines}`; corrupt or other version → `[]`), `save(lines)`, `add(lines, line)` (merges the same product+option), `setQty`, `remove`, `count`.
  - `reprice(lines, products): {lines: CartLine[]; notices: {productId, optionKey, kind:'price'|'out-of-stock'|'removed'}[]; subtotal:number}`.
  - `orderMessage(order: Order|DraftOrder, lang:Lang, opts?:{temporary?:boolean}): string` uses the brief §5 format with the D7 delivery line, `*Total (plants): Rs. …*`, and the warning line when temporary.
  - `leadMessage(lead)`: `Hello Manakamana Flora Farm, I'm [Name]. I'd like to inquire about: [Product/Question].`
  - `waUrl(number:string, text:string): string`; `tempOrderId(now:Date, rnd?:()=>number)`.
  - `sendTelegram(text:string, deps?:{fetch, token, chatId}): Promise<{ok:boolean}>` uses `sendMessage` with `parse_mode` omitted (plain text), has a timeout of 5 s, and never throws.

- [ ] **Step 1: Failing tests.**
  - Adding the same line twice gives qty 2.
  - Corrupt localStorage gives `[]`.
  - `reprice` flags a price change and drops an option now out of stock with a notice.
  - The message for a 2-line order matches an exact multi-line snapshot (brief layout, `Delivery: by distance (to be confirmed)`).
  - `waUrl('9779801069699', 'नमस्ते & #1 🌿\nline')` decodes back exactly.
  - `tempOrderId` matches `/^MFF-\d{8}-T[A-Z0-9]{4}$/`.
  - `sendTelegram` with a failing fetch resolves `{ok:false}`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: cart, pricing and message builders`.

### Task 5: Public API (orders, leads, health) with spam protection

**Files:**
- Create: `src/app/api/orders/route.ts`, `src/app/api/leads/route.ts`, `src/app/api/health/route.ts`, `src/lib/rateLimit.ts`, `src/lib/clientIp.ts`, `vercel.json` (cron daily `/api/health`)
- Test: `src/__tests__/api.orders.test.ts`, `src/__tests__/api.leads.test.ts`

**Interfaces:**
- Consumes: `getStore`, `reprice`, `orderMessage`, `sendTelegram`, `normalizeNepalPhone`.
- Produces:
  - `POST /api/orders` body `{lines, customer:{name, phone, email?, address, area, deliveryDate, payment, notes?}, lang, hp:'', startedAt:number}`.
    - Success: `201 {id, message, waUrl|null}`.
    - Errors: `422 {errors:{field:msg}}`; `409 {notices}` (price or stock changed: the client shows them and the customer reviews and resubmits); `429`.
    - Honeypot or a fill under 3 s: `202 {id:null}` with nothing saved or alerted.
  - `POST /api/leads` body `{name, phone, productId?, topic, question, transcript, lang, hp, startedAt}` → `201 {id, waUrl|null}`.
  - `GET /api/health` → `200 {ok:true}` after reading settings.

- [ ] **Step 1: Failing tests** (call the route handlers directly with `Request` objects, local store in a temp dir, and a stubbed `sendTelegram`):
  - A valid order gives 201, the ID matches the pattern, it is saved, and Telegram is called once with the message.
  - A client `unitPrice` lower than the store price → 409 with a `price` notice and nothing saved.
  - An out-of-stock option → 409.
  - A missing phone → 422 `errors.phone`.
  - An email that is given but invalid → 422.
  - A delivery date in the past → 422.
  - `hp` filled → 202, nothing saved.
  - The 6th order from the same IP within an hour → 429.
  - Telegram failing → still 201, with `telegramSent=false`.
  - A blank settings WhatsApp → 201 with `waUrl:null`.
  - A lead without a phone → 422.
  - A valid lead → saved, alerted, and its `waUrl` contains the lead message.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with Zod schemas from Task 2. The IP comes from `x-forwarded-for` (first entry) or falls back to `'local'`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: orders, leads and health api with spam limits`.

### Task 6: Admin (auth, products, orders, leads, settings, uploads)

**Files:**
- Create: `src/lib/auth.ts`, `scripts/hash-password.mjs`, `src/middleware.ts` (admin gate + `/`→`/en` rewrite, see Task 7), `src/app/admin/login/page.tsx`, `src/app/admin/(panel)/layout.tsx`, `src/app/admin/(panel)/page.tsx` (launch checklist + counts), `…/products/page.tsx`, `…/products/[id]/page.tsx`, `…/orders/page.tsx`, `…/leads/page.tsx`, `…/settings/page.tsx`, `src/app/admin/actions.ts` (server actions), `src/app/api/admin/upload/route.ts`
- Test: `src/__tests__/auth.test.ts`, `src/__tests__/admin.actions.test.ts`, `src/__tests__/admin.ui.test.tsx`

**Interfaces:**
- Consumes: `getStore`, schemas, `toWhatsAppNumber`, `sendTelegram`.
- Produces:
  - `hashPassword(pw)` / `verifyPassword(pw, hash)` (scrypt, constant-time).
  - `createSession()` / `readSession(cookie)` (jose HS256, 7 days, cookie `mff_admin`, httpOnly, sameSite lax, secure in production).
  - Login is limited to 5 failed attempts per 15 minutes per IP.
  - Server actions (each checks the session first): `toggleStock(id, optionKey|null, inStock)`, `saveProduct(form)`, `deleteProduct(id)`, `setOrderStatus`, `setLeadStatus`, `saveSettings(form)`, `sendTestAlert()`, `retryTelegram()`.
  - Each action calls `revalidatePath` for the affected public paths in both languages.
  - `saveSettings` normalises WhatsApp with `toWhatsAppNumber` and rejects invalid input with a message (D13).
  - Upload: multipart image → sharp → `/uploads/<slug>-<ts>-{480,960,1600}.webp` (local) or Supabase Storage. It requires a session; max 8 MB; jpeg/png/webp only.

- [ ] **Step 1: Failing tests.**
  - A wrong password is rejected; the 6th attempt → locked.
  - A tampered or expired cookie → `readSession` returns null, and middleware redirects `/admin/orders` to `/admin/login`.
  - `toggleStock` without a session throws and doesn't change the store.
  - With a session, `toggleStock` changes only that option and calls `revalidatePath('/en/plants/<slug>')` and `'/ne/plants/<slug>'`.
  - `saveSettings({whatsapp:'98-0106-9699'})` stores `9779801069699`; `'12345'` → error "Enter a Nepali mobile number".
  - Saving a price clears `priceIsReference` for that product.
  - The products list renders a stock switch per plant and per option, with accessible names like "Monstera Deliciosa — Big pot in stock".
  - The settings page shows a **Test WhatsApp** link to `https://wa.me/<number>`.
  - The checklist lists blank fields.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The admin UI is mobile-first and uses the site tokens, with a light surface for legibility and large switches (44 px).
  - Orders and leads show newest first, a status select, and WhatsApp/call buttons.
  - Telegram-failed rows are marked, with a retry.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: owner admin with auth, stock, prices, orders, leads, settings`.

### Task 7: Site shell, routing and motion layer

**Files:**
- Create: `src/app/[lang]/layout.tsx` (html lang, fonts, Lenis, cursor, transitions, preloader, header, footer, cart drawer, chat mount, sticky WhatsApp), `src/components/{Header,Footer,SearchBox,CartDrawer,CartBadge,LangToggle,StickyWhatsApp,Logo,ProductCard,OptionPicker,WishlistButton,Price}.tsx`, `src/cart/useCart.ts` (React context over `cartStore`), `src/wishlist/useWishlist.ts` (key `mff-wishlist`), `src/motion/{Lenis,Reveal,Cursor,PageTransition,Preloader,Magnetic}.tsx`, `src/search/index.ts` (`buildSearchIndex(products)`, `suggest(index, query, lang, limit=6)`)
- Modify: `src/middleware.ts` (rewrite every path except `/ne…`, `/admin…`, `/api…`, `/_next…` and files to `/en…`)
- Test: `src/__tests__/shell.test.tsx`, `src/__tests__/search.test.ts`, `src/__tests__/cart-ui.test.tsx`

**Interfaces:**
- Consumes: `t`, `formatNpr`, cart logic, settings.
- Produces:
  - `useCart(): {lines, add(product, optionKey, qty), setQty, remove, count, subtotal, notices, open(), close()}`.
  - `useWishlist(): {ids, toggle(id), has(id)}`.
  - `<ProductCard product lang />`: image, names, short description, price of the selected option, an option picker (out-of-stock options disabled with "(out of stock)"), Add to Cart (disabled with "Out of stock" when nothing is available), and a heart.
  - `<Reveal as stagger>` wraps sections.
  - The cursor is active only with `(pointer:fine)` and no reduced motion.

- [ ] **Step 1: Failing tests.**
  - `suggest(index,'chameli','en')` → Jasmine first; `suggest(index,'सयपत्री','ne')` → Marigold; `suggest(index,'ficus lyrata','en')` → Fiddle Leaf Fig.
  - Adding from a card opens the drawer, the badge reads 1, and the drawer has a `data-lenis-prevent` panel.
  - The drawer shows the delivery-by-distance line.
  - The Escape key closes the drawer and returns focus.
  - The language toggle links `/plants/monstera-deliciosa` ↔ `/ne/plants/monstera-deliciosa`.
  - The skip link comes first.
  - The sticky WhatsApp renders only when the number is set.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Preloader (spec §13a.2):
    - a seed splits and a sprout uncurls in SVG (≤ 1.6 s);
    - a translucent overlay over the already painted page;
    - `sessionStorage` key `mff-preloaded`; skipped under reduced motion.
  - Page transition: a leaf panel wipe under 600 ms on client navigations.
  - Lenis gets `allowNestedScroll: true`.
  - Reveals use GSAP with a split-lines heading mask.
  - Fly-to-cart dot and badge bounce.
- [ ] **Step 4: Run.** Expected: PASS. Run `npm run build`.
- [ ] **Step 5: Commit** `feat: site shell, routing, cart drawer and motion layer`.

### Task 8: Home page and 3D hero

**Files:**
- Create: `src/app/[lang]/page.tsx`, `src/hero/{Hero.tsx,Scene.tsx,capabilities.ts}`, `src/components/home/{CategoryTiles,PlantOfMonth,Featured,SeasonalOffer,WhyUs,Testimonials,VisitUs}.tsx`, `public/hero/hero-still-{960,1920}.webp` (rendered from the scene by `scripts/dev/hero-still.mjs`)
- Test: `src/__tests__/home.test.tsx`, `src/__tests__/capabilities.test.ts`

**Interfaces:**
- Consumes: shell, store, the Agritech pattern `isSoftwareRenderer`.
- Produces: `heroMode({reducedMotion, webgl, softwareGL, coarse, narrow, lowCores}): 'static'|'3d'`. 3D only when every condition is favourable.

- [ ] **Step 1: Failing tests.**
  - `heroMode` → 'static' for each of: reduced motion, no WebGL, SwiftShader, width < 768, coarse+lowCores.
  - The home page renders the h1 "Grow Something Beautiful" with the exact subtext, the CTAs "Shop Plants" → `/shop` and "Visit the Nursery" → `/contact`, five category tiles, and featured cards.
  - Testimonials are absent when the list is empty.
  - The offer banner is absent when disabled.
  - Visit Us has hours from settings and a lazy map.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Scene: R3F canvas, lazy `next/dynamic` with `ssr:false`, mounted after first paint (`requestIdleCallback`).
  - Content: a low-poly terracotta pot plus about 30 instanced leaf meshes in a slow spiral, about 400 pollen points (additive, fog), and a mouse-driven camera tilt of ±6° with damping.
  - Throttling: `frameloop="demand"`, invalidated each frame only while visible; paused off screen and when the tab is hidden.
  - The static still fills the same frame as the fallback.
  - Consult `ui-ux-pro-max` for category tile layout and the taste skill for section rhythm. Log waivers for the WebGL scene, motion and the phone number in `.taste-skill/waivers.json`, with the brief as the reason.
- [ ] **Step 4: Run.** Expected: PASS. Run a headless GPU screenshot check of the hero at 1440 and 390.
- [ ] **Step 5: Commit** `feat: home page and 3d hero`.

### Task 9: Shop, category, product, wishlist pages

**Files:**
- Create: `src/app/[lang]/shop/page.tsx`, `src/app/[lang]/shop/[category]/page.tsx`, `src/app/[lang]/plants/[slug]/page.tsx`, `src/app/[lang]/wishlist/page.tsx`, `src/components/{Gallery,Zoom,CareInfo,QtyStepper,RelatedPlants,ShopControls}.tsx`, `src/shop/query.ts` (`filterSort(products, {category, sub, q, sort, inStockOnly})`)
- Test: `src/__tests__/shop.test.ts`, `src/__tests__/product.test.tsx`

**Interfaces:**
- Consumes: store, `ProductCard`, `useCart`, search.
- Produces: product page `generateMetadata` (title "<Name> (<Local>) — buy in Kathmandu | Manakamana Flora Farm").

- [ ] **Step 1: Failing tests.**
  - `filterSort` sorts by price ascending (by lowest in-stock option price), descending, name and newest.
  - `q='suntala'` matches Orange by its local name.
  - `inStockOnly` hides plants with no in-stock option.
  - The seasonal page has Winter and Summer tabs.
  - The product page: an out-of-stock option radio is disabled and labelled; choosing an option updates the price; quantity is limited to 1–99.
  - "Ask about this plant" calls `openChat({productId})`.
  - A fully out-of-stock plant shows "Out of stock", the Add button is disabled, and "Ask about this plant" is still enabled.
  - Related plants are from the same category, excluding self, max 4.
  - **Review Focus 5:** rendering with a product whose option was turned off after the cart was filled shows the cart notice.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Gallery with keyboard arrows and pinch/hover zoom. Unknown slug → `notFound()`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: shop, category, product and wishlist pages`.

### Task 10: Cart page, checkout, thank-you

**Files:**
- Create: `src/app/[lang]/cart/page.tsx`, `src/app/[lang]/checkout/page.tsx`, `src/components/checkout/{CheckoutForm,OrderSummary}.tsx`, `src/app/[lang]/order/[id]/page.tsx`
- Test: `src/__tests__/checkout.test.tsx`

**Interfaces:**
- Consumes: `useCart`, `POST /api/orders`, `orderMessage`, `waUrl`, `tempOrderId`.

- [ ] **Step 1: Failing tests** (fetch mocked).
  - Empty submit → errors under Name, Phone, Address and Delivery date; focus goes to Name.
  - The Area select has exactly Kathmandu / Lalitpur / Bhaktapur / Other.
  - Payment has the four methods.
  - The date minimum is tomorrow (Nepal date).
  - A 201 response opens `waUrl` (injected `openUrl` spy), routes to `/order/<id>` and clears the cart.
  - A 201 with `waUrl:null` → still routes to the thank-you page, with no WhatsApp open.
  - A 409 shows each notice inline; the cart is updated, not cleared.
  - A network failure → the message says the order isn't confirmed, offers WhatsApp with a `T`-ID message containing "⚠️ Not recorded online", and keeps the cart.
  - The thank-you page shows the ID and the exact brief text.
  - Totals show `Rs.` format and the delivery-by-distance line.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Opening WhatsApp: `window.location.href` on mobile, `window.open` on desktop (the popup is opened synchronously in the click handler before the fetch, then its location set, to avoid popup blockers).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: cart page, checkout and thank-you`.

### Task 11: Chat widget

**Files:**
- Create: `src/chat/{machine.ts,faq.ts,ChatWidget.tsx,chatBus.ts}`
- Test: `src/__tests__/chat.machine.test.ts`, `src/__tests__/chat.widget.test.tsx`

**Interfaces:**
- Consumes: settings FAQ, a product search (`suggest`), `POST /api/leads`, `waUrl`, `leadMessage`.
- Produces: `openChat(detail?: {productId?:string; topic?:string})`. The state machine has steps `greet → topic → (answer | plantQuery → plantAnswer) → askName → askPhone → handoff`.

- [ ] **Step 1: Failing tests.**
  - Opening shows the exact greeting after the typing indicator, with the five quick replies labelled as in the brief.
  - "Delivery information" answers from the FAQ, including the distance wording.
  - "Price & availability" + "monstera" lists four option prices and stock.
  - Opening from a product prefills the topic with that plant.
  - Hand-off asks for name then phone; an invalid phone re-asks.
  - A valid phone POSTs the lead, then shows Continue on WhatsApp (hidden when the number is blank), Call us and Email us (each hidden when blank).
  - **D12:** closing before the phone is given sends nothing.
  - State survives remount via `sessionStorage` key `mff-chat`.
  - Escape minimises; the panel has `data-lenis-prevent`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: chat with faq answers and lead hand-off`.

### Task 12: About, contact, SEO, Nepali pass and verification

**Files:**
- Create: `src/app/[lang]/about/page.tsx`, `src/app/[lang]/contact/page.tsx`, `src/app/[lang]/credits/page.tsx`, `src/seo/{jsonld.ts,metadata.ts}`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/[lang]/plants/[slug]/opengraph-image.tsx`, `README.md`, `DEPLOY.md`, `scripts/dev/{lighthouse.sh,checks.mjs}`
- Test: `src/__tests__/seo.test.ts`, `src/__tests__/i18n.coverage.test.ts`

- [ ] **Step 1: Failing tests.**
  - JSON-LD for a product has `@type Product`, `offers.priceCurrency 'NPR'`, `availability` `InStock`/`OutOfStock` from live stock, and `lowPrice`/`highPrice` across options.
  - `Store` has `address.addressLocality 'Kathmandu'` and `streetAddress` containing "Hattigauda".
  - The sitemap lists every product in both languages.
  - hreflang alternates are present.
  - The home title contains "Plant Nursery in Kathmandu".
  - The i18n coverage test renders each public page in `ne` and finds no English-only dictionary fallbacks.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The contact page has a lazy map (IntersectionObserver) and hides blank lines.
  - README covers running locally, `npm run seed`, `npm run hash-password`, and the admin URL.
  - DEPLOY.md is a step-by-step owner guide: Supabase project + migration, Vercel import + env vars, BotFather + chat ID, cron, domain.
- [ ] **Step 4: Verify.**
  - `npm run test:run` all green; `npm run build`.
  - `npm start` and `scripts/dev/checks.mjs` (headless GPU), covering:
    - keyboard through menu, drawer, product, checkout and chat;
    - reduced motion → static hero, no cursor;
    - 390 and 1440 screenshots of every page, reviewed;
    - an order end-to-end on the local store with a Telegram stub logging to `.data/telegram.log`.
  - `scripts/dev/lighthouse.sh` on `/`, `/shop`, `/plants/monstera-deliciosa`, `/ne/` must meet the Global Constraints.
  - Taste checkers via the gate on the running URL, with waivers only for brief-mandated items.
- [ ] **Step 5: Commit** `feat: about, contact, seo, nepali and verification`.
