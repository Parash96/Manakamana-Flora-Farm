# Manakamana Flora Farm: online plant shop (design)

Status: draft for owner approval · 2026-12-13

## 1. Intent

Manakamana Flora Farm is a plant nursery in Hattigauda, Kathmandu with **no website or social page yet**. The owner wants a premium online shop where people in the Kathmandu valley can browse the nursery's plants, order them, and ask questions. **The owner runs it alone**, from a phone. So:

- **No order or question may be lost.** Every order, and every chat inquiry where the visitor has given a name and phone, reaches the owner automatically, even if the customer never presses Send in WhatsApp. Questions from visitors who leave before giving contact details are not saved or sent (owner decision D12), so every alert is someone the owner can call back.
- **The owner changes prices and stock without help**, any time, from a password-protected admin page, and the shop shows it immediately.
- **The site should feel exceptional**, cinematic and immersive in the manner of activetheory.net, but botanical, and still fast on Nepali mobile connections.

Success means:
- a customer on a mid-range Android phone can find a plant, choose a pot or bag, and send an order in under two minutes;
- the owner gets a Telegram alert for every order and inquiry;
- the owner can flip a plant to "out of stock" in a few taps.

## 2. Decisions made with the owner (2026-12-13)

| # | Decision | Owner's words / choice |
|---|---|---|
| D1 | The owner monitors and runs the shop alone | "it will be monitored by me" |
| D2 | Chat: automated replies first, then the conversation reaches the owner | "send automated text to them and then send those messages to me via whatsapp or any other app" |
| D3 | Orders reach the owner the same way as chat messages | "send me their total order the same way" |
| D4 | Delivery to owner = **customer's WhatsApp hand-off (wa.me) + automatic Telegram alert to the owner**, both, plus saved in admin | "1 and 2 merged is good" |
| D5 | Every plant has **four options**: small pot, big pot, small plastic grow bag, big plastic grow bag (7 inch) | owner request |
| D6 | Each option has its **own price**; the owner can mark a **whole plant or a single option** out of stock | proposal accepted ("use your proposals") |
| D7 | **No fixed delivery charge**: "Delivery charges apply according to distance." The order total shows the plant subtotal plus "Delivery: to be confirmed" | owner request |
| D8 | No online presence exists: use **high-quality licensed plant photos from the web**, one matching each plant, replaceable from admin | owner |
| D9 | Prices: **reference prices from other nurseries** for now, every one editable in admin at any time | owner |
| D10 | Build approach **1: Next.js app + hosted database (Supabase) on Vercel** | owner chose 1 |
| D11 | Use the ui-ux-pro-max and taste skills where they fit; include activetheory-style animations | owner |
| D12 | Chat questions reach the owner **only once the visitor has given a name and phone** | "use the second one" |
| D13 | The owner can **add or update the WhatsApp number** in the admin page at any time | "make me able to update or add whatsapp number" |

## 3. Goals

- Shop with ~66 plants in 5 categories (appendix A §3) plus supplies, each with name, local (Nepali) name, scientific name, photos, care info and the four pot/bag options.
- Cart (drawer + page, saved in localStorage), checkout, order ID, WhatsApp hand-off, Telegram alert, thank-you page.
- Chat assistant, labelled **"Chat with us"** with a leaf icon: greeting, quick replies, FAQ answers, product prefill, name + phone capture, WhatsApp / call / email hand-off, lead saved + Telegram alert.
- Admin: products (add/edit/delete, photos upload, prices per option, stock per plant and per option, featured, "Pin as Plant of the Day"), orders (list, status New / Confirmed / Delivered / Cancelled), leads (list, mark handled), settings (contact details, hours, FAQ answers, seasonal offer text).
- Wishlist, instant search, Plant of the Day, seasonal offers, EN / नेपाली toggle, SEO, social links, sticky WhatsApp button on mobile.
- Cinematic design and motion (§6). Lighthouse mobile performance **≥ 85** (brief), aim for 90+; accessibility, best practices, SEO ≥ 90.

## 4. Non-goals (v1)

- Online payment processing. eSewa / Khalti / Bank Transfer / Cash on Delivery are **choices recorded on the order**; payment is arranged when the owner confirms.
- AI-powered chat (the brief marks it optional). The FAQ bot is rule-based and always offers WhatsApp.
- Email backup of orders. The owner chose Telegram as the automatic channel; email can be added later.
- Customer accounts, order tracking for customers, reviews submitted by customers.
- Delivery-fee calculation by distance (D7: the owner quotes it).

## 5. Anti-goals

- **Invented testimonials or reviews.** The testimonials section is built but hidden until the owner adds real ones in admin.
- **Copying activetheory.net.** Its motion vocabulary is the inspiration; its code, models, textures and layouts are not used.
- **A beautiful hero that makes phones slow.** The 3D scene must never delay the first paint, and it must never run on CPU-only WebGL (lesson from the Agritech site: software WebGL froze the page for 3 s).
- **A price or stock change that needs a developer or a rebuild.**
- **Losing track of which prices are only references.** Customers see reference prices as normal prices (the owner asked for them "for now"); admin flags each one (§8.4) until the owner saves a price.

## 6. Look and motion

### 6.1 Visual

- Palette (brief):
  - base deep forest `#0F1A14` / near-black;
  - leaf green `#7BC67B`;
  - soft cream `#F4F1E8`;
  - terracotta `#C9734A` for buttons and badges.
  
  All text pairs are checked for AA (body text 7:1 on the dark base where possible).
- Type: **Fraunces** (headings, variable optical size), **Inter** (body), **Mukta** for Devanagari. All are self-hosted woff2 and subset.
- Product photos sit on cream cards inside the dark page. The plants are the colour.
- Logo: a simple leaf mark + "Manakamana Flora Farm" wordmark, generated as SVG (Fraunces). It is also the favicon.

### 6.2 Motion (activetheory-inspired, botanical)

1. **Preloader**, under 2 s, first visit per session only. A seed splits and a sprout uncurls (SVG stroke + scale), then the hero is wiped in. It is skipped under reduced motion and on repeat page loads within the session.
2. **Hero 3D scene** (React Three Fiber):
   - Content: a slowly rotating potted plant built from simple low-poly leaves, floating leaves, and drifting "pollen" particles with depth fog in the dark green. The mouse tilts and parallaxes the camera; on phones, the device tilt is not used.
   - Loading rules:
     - The headline and CTAs are HTML and paint first. The canvas loads lazily after first paint and fades in.
     - Software-only WebGL, low-power devices (`navigator.hardwareConcurrency <= 4` plus coarse pointer), mobile widths and reduced motion get a **static hero image** (a rendered still of the same scene, WebP).
     - The scene pauses when off screen or the tab is hidden.
3. **Smooth inertia scrolling** (Lenis), with nested-scroll opt-outs (`data-lenis-prevent`) on the cart drawer, chat panel, modals and admin.
4. **Scroll reveals** (GSAP ScrollTrigger):
   - headings split into lines that rise and unmask;
   - cards fade and slide in with a stagger;
   - category tiles scale from 0.94 with the image inside counter-scaling (parallax within the frame).
5. **Page transitions**: a leaf-green panel wipes across between routes (App Router, client transition), under 600 ms.
6. **Custom cursor** (desktop, fine pointer only; revised 2026-12-13, home v2):
   - a small five-petal blossom (coral-pink petals, yellow centre) whose centre is the hotspot;
   - it turns gently with movement, opens its petals and grows over links and buttons, squishes on press, and sheds a few fading petals;
   - over [data-cursor] cards it shows a label ("View", "Add"); it is hidden over form fields and not shown on touch or in admin.
6a. **Petal background** (every public page; home v2): one fixed Canvas 2D layer under the content with drifting petals, leaves and pollen; sparse on content pages, richer on home and richest while the category ring is on screen; starts after load + idle, paused under the hero and in hidden tabs; off under reduced motion.
7. **Micro-interactions**:
   - magnetic CTA buttons;
   - "added to cart" fly-to-cart dot plus a badge bounce;
   - heart pop on wishlist;
   - image zoom on hover.
8. **Reduced motion**: everything above collapses to simple opacity fades. There is no Lenis, no cursor and no 3D.

The taste skill forbids WebGL on non-tech sites and pinned or cinematic motion. The brief explicitly asks for both, so the brief wins. Those findings are waived with the brief as the reason, as on the Agritech site.

## 7. Pages

| Route | Content |
|---|---|
| `/` Home | Preloader → Hero (3D) "Grow Something Beautiful" + subtext + **Shop Plants** / **Visit the Nursery** → "What are you looking for?" category ring (the 5 categories on a 3D ring that turns one card per wheel notch / touchpad stroke / horizontal swipe while the pointer is over it, releasing the page past the last card; every card links to its category; static grid under reduced motion; home v2) → Featured / best-selling grid → Plant of the Day (pinned plant, else a daily pick changing at Nepal midnight; glow frame, petal burst, tilt, countdown) → Seasonal offers → Why Manakamana Flora Farm (healthy nursery-grown plants, expert care advice, delivery in the Kathmandu valley) → Testimonials (hidden until real) → Visit Us (address, phone, WhatsApp, email, hours, WhatsApp / Call / Chat buttons + map) → Footer |
| `/shop` | All products; category filter tabs; search; sort (price low→high, high→low, name, newest); "In stock only" toggle |
| `/shop/[category]` | One per category (perennials, seasonal, indoor-ornamental, fruit, supplies); seasonal shows Winter / Summer sub-tabs |
| `/plants/[slug]` | Gallery with zoom; name, local name, scientific name; price for the chosen option; **option picker (4 options; out-of-stock options disabled and labelled)**; stock status; care (sunlight, water, season, height); quantity; **Add to Cart**; **Ask about this plant** (opens chat prefilled); wishlist heart; related plants |
| `/about` | Nursery story, farm photos (stand-ins until the owner uploads) |
| `/contact` | Address (Hattigauda, Kathmandu), phone, WhatsApp, email, hours, embedded Google Map (lazy) |
| `/cart` | Full cart |
| `/checkout` | Form (§9.2) |
| `/order/[id]` | Thank-you page with the order ID |
| `/wishlist` | Saved plants |
| `/admin/*` | Admin (§8.4) |
| `/ne/...` | Nepali UI for every public page |

Persistent on every public page: the header with search, the wishlist count, a cart icon with a live badge, the language toggle and the menu; the cart drawer and, once it has been closed, the floating cart bar (top right under the header: count, total, Checkout, View cart; hidden on /cart and /checkout); the chat button (bottom right, leaf, gentle pulse); and on mobile a sticky WhatsApp button (bottom left, so it doesn't clash with chat).

## 8. Data

### 8.1 Product

```
Product {
  id, slug, name, localName, scientificName,
  category: 'perennials' | 'seasonal' | 'indoor' | 'fruit' | 'supplies',
  subcategory: e.g. 'winter' | 'summer' | null,
  shortDescription, description,
  care: { sunlight, water, season, height },
  images: [{ url, alt, credit? }],
  options: [{ key: 'pot-small' | 'pot-big' | 'bag-small' | 'bag-big-7in', price (NPR int), inStock }],
  inStock,           // whole plant; false hides every option's Add button
  featured, plantOfTheMonth, sortOrder,
  priceIsReference,  // true until the owner saves a price (§8.4)
  createdAt, updatedAt
}
```

- Option labels:
  - EN: "Small pot", "Big pot", "Small grow bag", "Big grow bag (7 inch)";
  - NE: "सानो गमला", "ठूलो गमला", "सानो प्लास्टिक झोला", "ठूलो प्लास्टिक झोला (७ इन्च)".
- Supplies (category E) use their own simple options (e.g. size) instead of the four pot/bag options.
- **Reference prices** (D9) are set per plant from the market research (§12). The four options scale from them: small bag ×1.0, big 7-inch bag ×1.4, small pot ×1.8, big pot ×2.6. Prices are rounded to the nearest Rs 10. The owner edits them freely.

### 8.2 Order

```
Order {
  id: 'MFF-YYYYMMDD-NNNN' (NNNN = per-day sequence from the database),
  name, phone (normalised +977…), email?, address, area ('Kathmandu'|'Lalitpur'|'Bhaktapur'|'Other'),
  deliveryDate, payment ('Cash on Delivery'|'eSewa'|'Khalti'|'Bank Transfer'), notes?,
  items: [{ productId, name, optionKey, optionLabel, unitPrice, qty, lineTotal }],  // snapshot at order time
  subtotal, delivery: 'by-distance',
  status: 'new'|'confirmed'|'delivered'|'cancelled',
  telegramSent: bool, createdAt, lang
}
```

### 8.3 Lead (chat inquiry)

`Lead { id, name, phone, productId?, topic, question, transcript[], status: 'new'|'handled', telegramSent, createdAt, lang }`

### 8.4 Admin

- **Login**:
  - one owner, one password (env `ADMIN_PASSWORD`, stored hashed);
  - a signed httpOnly session cookie (7 days);
  - rate-limited attempts.
- **Products**:
  - a list with search and category filter;
  - each row has an **In stock** switch and four option switches inline (one tap each, optimistic update);
  - edit form for every field;
  - photo upload (to Supabase Storage; resized to WebP widths server-side; alt text required);
  - add, duplicate, delete (with confirm);
  - a "reference price" badge until edited, plus a filter "show reference prices";
  - featured and "Pin as Plant of the Day" toggles.
- **Orders**: newest first; status changes; a "Message on WhatsApp" button (opens wa.me to the customer with the order summary); a red marker if the Telegram alert failed.
- **Leads**: newest first, mark handled, WhatsApp/call buttons.
- **Settings**:
  - **WhatsApp number** (owner decision D13):
    - the owner adds or changes it at any time;
    - it is validated as a Nepali mobile number (accepts 98…, +977…, 00977…; stored as 977XXXXXXXXXX);
    - it is used by every wa.me link (checkout, chat, product pages, sticky mobile button) on the next page load, with no rebuild;
    - a **Test WhatsApp** button opens wa.me to the saved number;
  - phone, email, address, map query, opening hours;
  - social links (Facebook, Instagram, TikTok, all blank by default);
  - FAQ answers (EN/NE);
  - seasonal offer banner text and on/off;
  - the testimonials list (hidden while empty);
  - Telegram connection status and a **Send test alert** button.
- Must work well on a phone (the owner's main device).

### 8.5 Storage and access

- **Supabase Postgres** holds products, orders, leads and settings. **Supabase Storage** holds photos.
- All reads and writes happen on the **server** (Next.js route handlers / server components) with the service key. Row-level security denies everything to the anon key; the browser never talks to Supabase directly.
- **Local development without accounts**: a `DataStore` interface with two implementations, `supabase` and `local`. The `local` one uses JSON files in `.data/` and a local `public/uploads/` folder. Docker is not installed on this Mac, so the Supabase CLI local stack is not an option. The app chooses by env. All tests and local runs use `local`.
- Product pages are server-rendered, with revalidation on every admin change (`revalidatePath`). Price and stock changes are live immediately, including for search engines.

## 9. Ordering

### 9.1 Cart

- Add from category grids (default option = small grow bag if in stock, else the first in-stock option; the card shows an option picker) and from product pages.
- A slide-out drawer (animated) plus a `/cart` page. Quantity +/–, remove, change option. The first add of a session opens the drawer; after the shopper closes it (X, Escape, outside click; remembered for the session), adds update the floating cart bar instead, which reopens the drawer on "View cart".
- localStorage persistence (key `mff-cart`, versioned). On load, items are re-checked against current prices and stock. A changed price or an out-of-stock item shows a notice in the cart.
- Header badge with a live count and a bounce plus fly-to-cart animation on add.
- Totals: subtotal in NPR, format **Rs. 1,250** (Nepali UI: रु. १,२५०). "Delivery: charges apply according to distance — we'll confirm." Total = subtotal + "delivery to be confirmed".

### 9.2 Checkout

- Fields:
  - Full Name (required);
  - Phone (required, Nepal mobile or landline, normalised);
  - Email (optional, validated if given);
  - Delivery Address (required);
  - Area/City (Kathmandu / Lalitpur / Bhaktapur / Other);
  - Preferred Delivery Date (from tomorrow onward);
  - Payment Method;
  - Order Notes.
- Inline errors under each field; focus moves to the first error.
- **Place Order via WhatsApp**:
  1. POST `/api/orders`. The server **re-prices every line from the database** (never trusts the cart), rejects out-of-stock lines with a clear message, assigns the order ID, saves the order, and sends the Telegram alert. It returns the ID and the formatted message.
  2. The browser opens `https://wa.me/<owner>?text=<message>` (the app on mobile, WhatsApp Web on desktop).
  3. It navigates to `/order/[id]`: "Thank you! We've received your order and will contact you shortly to confirm." and clears the cart.
  
  If step 1 fails because the network is down, the customer is told plainly, the cart is kept, and WhatsApp is still offered with the message built in the browser. Nothing is ever shown as "received" when it wasn't saved.
- Message format follows the brief (appendix A §5), with the delivery line changed to "Delivery: by distance (to be confirmed)" and "*Total (plants): Rs. …*".

### 9.3 Telegram alert

- A bot created by the owner with @BotFather. The token and the owner's chat ID live in server env vars only.
- An order alert carries the same text as the WhatsApp message plus a link to the order in admin. A lead alert carries name, phone, product, question and a WhatsApp link to the customer.
- If the alert fails, the order is still saved, `telegramSent=false` is shown in admin, and the send is retried on the next admin visit.

## 10. Chat ("Chat with us")

- Floating leaf button with a gentle pulse. The panel opens with the greeting from the brief, after a typing animation.
- Quick replies (brief): Ask about a plant · Price & availability · Delivery information · Nursery location & hours · Talk to us on WhatsApp.
- **Answers**:
  - FAQ answers come from admin settings (delivery = by distance, areas, hours, location, payment options, care basics);
  - "Ask about a plant" and "Price & availability" search the catalog by name or local name and answer with live price per option and stock, linking to the plant;
  - opened from a product page, the inquiry is prefilled with that plant.
- **Hand-off**:
  1. The visitor gives their name and phone (validated). The chat saves a lead (POST `/api/leads`), which triggers a Telegram alert.
  2. It then offers **Continue on WhatsApp** (prefilled: "Hello Manakamana Flora Farm, I'm [Name]. I'd like to inquire about: [Product/Question]."), **Call us** (tel:) and **Email us** (mailto:).
- Conversation state is kept in sessionStorage and survives navigation and language switches. Everything is keyboard accessible, and Esc minimises.

## 11. Other features

- **Search**:
  - the header search gives instant suggestions (name, local name, scientific name, category) as you type;
  - Enter opens `/shop?q=`;
  - it works offline-tolerant from a small JSON index served with the page.
- **Wishlist**: a heart on cards and product pages, saved in localStorage, with a `/wishlist` page.
- **Plant of the Day and seasonal offers**: the owner can pin a Plant of the Day in admin (otherwise a deterministic daily pick from in-stock plants with photos, keyed by the Nepal date; home revalidates every 5 minutes); the offer hides itself when nothing is set.
- **EN / नेपाली**:
  - path-based (`/` and `/ne/`);
  - navigation, categories, buttons, forms, cart, checkout, chat and messages are fully translated;
  - product names show the local name alongside the English one;
  - product descriptions stay English in v1 (an optional `descriptionNe` field can be added later).
- **SEO**:
  - per-page titles and descriptions; Open Graph images (generated per product);
  - `schema.org` `Store`/`LocalBusiness` with Hattigauda address and hours;
  - `Product` with `Offer`, `price`, `priceCurrency NPR`, `availability`;
  - `BreadcrumbList`, `sitemap.xml`, `robots.txt`, hreflang;
  - target phrases "plant nursery Kathmandu", "buy plants online Nepal" and "fruit plants Kathmandu" in titles and headings where natural.
- **Social and footer**:
  - Facebook / Instagram / TikTok links shown only when set;
  - footer with logo, quick links, categories, contact, hours, social, "© 2026 Manakamana Flora Farm, Hattigauda, Kathmandu".

## 12. Content

- **Catalog**: every plant named in appendix A §3, plus supplies (pots, potting mix, compost, tools). Each entry carries:
  - English and Nepali (local) names, the scientific name, and short care facts (sunlight, water, season, height);
  - descriptions written plainly in English. The nursery's own facts must not be invented: no claims such as "grown here for 20 years".
- **Photos**:
  - one high-quality licensed photo per plant, matching the species. Unsplash's search API was blocked from this environment in the Agritech build, so the sources are Wikimedia Commons, with credits on a `/credits` page;
  - processed to WebP at 480/960/1600 with blur placeholders;
  - all replaceable from admin uploads. `IMAGES-TO-REPLACE.md` lists them.
- **Reference prices** come from Nepali listings found on 2026-12-13:
  - Daraz Nepal: snake plant Rs 650, Monstera Rs 1,400;
  - YourKoseli: snake plants Rs 950–1,250;
  - the Kathmandu Post (2019) average for small plants was Rs 500–800 and for styled pots Rs 1,200–1,500.
  
  Fruit saplings are set a bit above Indian online sapling prices (₹150–250), as no Nepali sapling prices were found.
- **Business details are blank until the owner provides them**: WhatsApp number, phone, email, opening hours, exact address, map pin, social links.
  - Admin shows a **launch checklist** listing every blank field.
  - While the WhatsApp number is blank, the public site still works and orders and leads are still saved and sent to Telegram. The "Continue on WhatsApp" buttons are hidden, and an admin-only banner says WhatsApp is not set.
  - Blank phone, email, hours or map simply hide their line or section. *(builder call)*

## 13. Tech

- Next.js (App Router, latest stable), React, Tailwind CSS 4, GSAP + ScrollTrigger, Lenis, three.js via React Three Fiber + drei (lazy chunk), Zod (validation), jose (session cookie), sharp (image processing).
- Hosting on Vercel (free tier); Supabase (free tier); Telegram Bot API.
- Tests:
  - Vitest + Testing Library for logic and components;
  - Playwright-style browser checks through puppeteer-core with the installed Chrome, run **hidden (headless) with real GPU flags**, so no windows pop up on the owner's screen;
  - Lighthouse via the CLI.
- Code is clean, commented and modular. All business settings live in admin, with fallbacks in `src/config/site.ts`.

## 13a. Builder calls settled after the builder check (2026-12-13)

1. **Finish line.**
   - The plan ends with a **complete, tested shop running locally on the `local` DataStore**, plus Supabase migrations, a Telegram sender tested against a stub, and a written deployment guide.
   - Going live (Vercel + Supabase + bot in the owner's name) is a separate step after the owner creates the accounts, as with the Agritech site.
   - A **daily keep-alive** (Vercel Cron hitting `/api/health`, which reads one row) stops the free Supabase project from pausing.
2. **Preloader and LCP.**
   - The hero HTML (headline, subtext, CTAs) is server-rendered and painted at once.
   - The preloader is a translucent overlay that fades away. It never sets `visibility:hidden` or `display:none` on the hero. It stays under 1.6 s and plays on the first visit per session only.
   - Lighthouse (≥ 85, aim 90) is measured on the home page with it.
3. **Supplies (category E) are in v1.**
   - Options are generic, with `{ key, label {en,ne}, price, inStock }`. Plants always use the four fixed keys; supplies use free-form options.
   - Seed items: plastic pots (small / medium / large), ceramic pots (small / large), potting mix (5 kg / 10 kg), organic compost (5 kg / 10 kg), and tools (hand trowel, pruning shears, watering can, each a single "Standard" option).
4. **Spam protection** for `/api/orders` and `/api/leads`:
   - a hidden honeypot field and a minimum fill time;
   - a per-IP limit (orders 5/hour, leads 10/hour) stored in the DataStore (a Supabase table in production);
   - no CAPTCHA.
5. **Nepali text.** The builder writes all Nepali UI text, FAQ answers and plant local names. The owner reviews before launch (added to §15).
6. **Offline order fallback.**
   - If saving the order fails, the browser builds the WhatsApp message with a **temporary ID `MFF-YYYYMMDD-T` + 4 random characters** and the line "⚠️ Not recorded online: please confirm by reply."
   - The customer is told the order is not yet confirmed. The cart is kept until they return to the shop.
7. **Order sequence.** The day boundary is Nepal time (UTC+5:45). Category slugs are `perennials`, `seasonal`, `indoor`, `fruit`, `supplies`. `ADMIN_PASSWORD` is compared with a constant-time check against an scrypt hash generated at setup.

## 14. Left to the builder

- Exact low-poly plant geometry, particle counts and camera path, within the §6.2 rules and the performance budget.
- Component structure, route-handler layout, and the exact Supabase schema SQL (it must match §8).
- Copy for FAQ answers (from §9–§11 facts only), category intros and "Why us" points (no invented facts).
- Which Wikimedia photos, provided each matches the named plant and has a licence allowing commercial use.

## 15. Owner checklist before launch (not code)

1. Create free accounts in the owner's name: Vercel, Supabase, and a Telegram bot via @BotFather (I will walk through each).
2. Provide: WhatsApp number, phone, email, opening hours, exact address / map pin, social links.
3. Review and correct reference prices in admin.
4. Read through the Nepali text (navigation, buttons, checkout, chat, FAQ, local plant names) and correct anything.
5. Replace stand-in photos with the nursery's own over time.
6. Choose a domain (e.g. manakamanaflorafarm.com.np).

---

## Appendix A: the owner's brief (verbatim)

The owner's original brief, as pasted on 2026-12-13, follows. Where it conflicts with §2 (later owner decisions), §2 wins: delivery charges are by distance, the automatic owner channel is Telegram instead of email, and there are four pot/bag options.

```
Build a complete, production-ready e-commerce website for "Manakamana Flora Farm", a plant nursery located in Hattigauda, Kathmandu, Nepal.

1. DESIGN DIRECTION (reference: activetheory.net)
Take visual and interaction inspiration from https://activetheory.net — an immersive, cinematic, award-style creative website — but adapt it to a nature/botanical theme.
- Dark, premium base (deep forest green #0F1A14 / near-black) with fresh accents (leaf green #7BC67B, soft cream #F4F1E8, a warm terracotta #C9734A for buttons/badges).
- Full-screen animated HERO: a slow-moving 3D/WebGL scene (Three.js or React Three Fiber) of floating leaves or a rotating potted plant, with subtle particle "pollen" drifting. Mouse movement gently tilts/parallaxes the scene. Provide a lightweight static-image fallback on mobile and low-power devices.
- Hero headline: "Grow Something Beautiful" with subtext "Perennials, seasonal flowers, ornamentals & fruit plants — nurtured in Hattigauda, Kathmandu." CTA buttons: "Shop Plants" and "Visit the Nursery".
- Smooth inertia scrolling (Lenis), scroll-triggered reveal animations (GSAP ScrollTrigger), staggered fade/slide-in of cards, and smooth page transitions.
- Custom animated cursor on desktop that grows over clickable items.
- Short branded preloader (a sprouting-seed animation, under 2 seconds).
- Elegant typography: a modern serif for headings (e.g. "Fraunces" or "Playfair Display") and a clean sans for body (e.g. "Inter").
- Fully responsive, mobile-first. Performance matters: lazy-load images, use WebP, keep Lighthouse performance above 85. Respect prefers-reduced-motion.

2. PAGES & SECTIONS
- Home: Hero → Shop by Category (large animated category tiles) → Featured/Best-selling plants → "Why Manakamana Flora Farm" (healthy nursery-grown plants, expert care advice, delivery in Kathmandu valley) → Customer testimonials → Visit Us (map + hours) → Footer.
- Shop: all products with category filter tabs, search bar, sort (price low/high, name, newest).
- Category pages: one per category (see section 3).
- Product detail page: image gallery with zoom, name, scientific name, price (NPR), size/pot options, stock status, care info (sunlight, watering, season, height), quantity selector, "Add to Cart" button, and related plants.
- About Us: story of the nursery, photos of the farm.
- Contact: address (Hattigauda, Kathmandu), phone, WhatsApp, email, opening hours, embedded Google Map.
- Cart page and Checkout page (see section 5).

3. PRODUCT CATALOG — SORTED BY TYPE
Group plants into these categories. Each category page shows a grid of cards with a HIGH-QUALITY image, plant name, short description, price and an "Add to Cart" button.
Use high-resolution, royalty-free plant photos (Unsplash/Pexels) as placeholders, each matching the actual plant named, and make it easy for me to replace them with my own nursery photos later. Add descriptive alt text on every image.
A) Perennial Plants: Bougainvillea, Hibiscus, Jasmine (Chameli), Ixora, Lavender, Daylily, Rosemary, Rose (various colours), Gardenia, Plumeria (Frangipani)
B) Seasonal Flowers
   Winter: Marigold (Sayapatri), Petunia, Pansy, Calendula, Dianthus, Snapdragon, Chrysanthemum (Godavari), Dahlia
   Summer: Zinnia, Cosmos, Sunflower, Portulaca, Salvia, Vinca
C) Ornamental & Indoor Plants: Money Plant (Pothos), Snake Plant, Areca Palm, Monstera Deliciosa, Peace Lily, ZZ Plant, Rubber Plant, Fiddle Leaf Fig, Croton, Aglaonema, Calathea, Ferns, Succulents & Cacti, Bonsai
D) Fruit Plants: Mango, Lemon, Orange (Suntala), Guava, Pomegranate, Avocado, Kiwi, Litchi, Papaya, Dragon Fruit, Banana, Persimmon (Haluwabed)
E) Pots, Soil & Gardening Supplies (optional): Ceramic/plastic pots, potting mix, organic compost/fertilizer, gardening tools
Store all products in a single, easy-to-edit data file (e.g. products.json) or a simple admin panel, with these fields:
id, name, localName, scientificName, category, subcategory, price (NPR), sizes/options, images[], shortDescription, careInfo {sunlight, water, season, height}, inStock, featured.
Include a simple admin dashboard (password-protected) where I can add, edit, delete products, upload images, change prices and mark items in/out of stock.

4. SHOPPING CART
- Customers can add items to the cart from category grids and product pages, choose size/option and quantity.
- Animated slide-out cart drawer plus a full cart page.
- Cart persists in localStorage so users can browse and checkout later, even after closing the browser.
- Cart icon in the header with a live item-count badge and a small "added" animation.
- Ability to update quantity, remove items, and see subtotal, delivery charge (configurable; e.g. free above NPR [amount] inside Kathmandu valley) and grand total in NPR (format: Rs. 1,250).

5. CHECKOUT → ORDER SENT TO ME ON WHATSAPP
- Checkout form fields: Full Name, Phone Number (Nepal format, required), Email (optional), Delivery Address, Area/City (dropdown: Kathmandu, Lalitpur, Bhaktapur, Other), Preferred Delivery Date, Payment Method (Cash on Delivery / eSewa / Khalti / Bank Transfer), Order Notes.
- Validate all required fields.
- When the user presses "Place Order via WhatsApp":
  1. Generate a unique Order ID (e.g. MFF-20261212-0042).
  2. Build a neatly formatted order message and open WhatsApp using https://wa.me/[977XXXXXXXXXX]?text=<URL-encoded message> so it works on both mobile (WhatsApp app) and desktop (WhatsApp Web).
  3. Message format:
     🌿 *New Order – Manakamana Flora Farm*
     Order ID: MFF-20261212-0042
     👤 Name: …
     📞 Phone: …
     📍 Address: …, Area: …
     📅 Delivery date: …
     💳 Payment: …
     🛒 *Items:*
     1. Monstera Deliciosa (Medium) × 2 – Rs. 2,400
     2. Marigold (Tray of 6) × 3 – Rs. 900
     Subtotal: Rs. 3,300
     Delivery: Rs. 150
     *Total: Rs. 3,450*
     📝 Notes: …
- ALSO send a backup copy of the same order automatically to my email ([your-email@example.com]) using EmailJS, Formspree or a serverless function, and save it to the admin dashboard's "Orders" list (status: New / Confirmed / Delivered / Cancelled). That way no order is lost if the customer doesn't press "Send" in WhatsApp.
- After checkout, show a thank-you page with the Order ID and message: "Thank you! We've received your order and will contact you shortly to confirm." Then clear the cart.
- Keep the WhatsApp number, email and delivery charges in one config file so I can change them easily.

6. CHATBOT / LIVE INQUIRY WIDGET
- Floating chat button (bottom-right, leaf icon, gentle pulse animation) on every page.
- When the user opens it, show an automated greeting with a typing animation: "Namaste 🙏 Welcome to Manakamana Flora Farm! 🌿 How can we help you today?"
- Quick-reply buttons: "🌱 Ask about a plant" • "💰 Price & availability" • "🚚 Delivery information" • "📍 Nursery location & hours" • "💬 Talk to us on WhatsApp"
- Answer common questions automatically (delivery areas and charges, opening hours, location, care tips, payment options) from an editable FAQ list.
- If the user asks about a specific product, or opens the chat from a product page, pre-fill the inquiry with that product's name.
- Ask for the user's name and phone number, then hand off to a real person: open WhatsApp (wa.me link) with a pre-filled message such as "Hello Manakamana Flora Farm, I'm [Name]. I'd like to inquire about: [Product/Question]."
- Also offer "Call us" (tel: link) and "Email us" options.
- Save chat inquiries (name, phone, question) to the admin dashboard as leads.
- Optional upgrade: make the bot AI-powered (answers plant-care questions using the product catalog), but it must always offer the WhatsApp handoff.

7. EXTRA FEATURES
- Search with instant suggestions.
- "Plant of the Day" feature and seasonal offers section.
- Wishlist (heart icon, saved in localStorage).
- Language toggle: English / नेपाली (at least for navigation, categories and buttons).
- SEO: meta tags, Open Graph images, schema.org Product and LocalBusiness markup, sitemap. Target keywords such as "plant nursery Kathmandu", "buy plants online Nepal", "fruit plants Kathmandu".
- Social links (Facebook, Instagram, TikTok) and a sticky WhatsApp button on mobile.
- Footer: logo, quick links, categories, contact details, opening hours, social icons, "© 2026 Manakamana Flora Farm, Hattigauda, Kathmandu".

8. TECH STACK (suggested)
Next.js (React) + Tailwind CSS, GSAP + Lenis for animation, Three.js / React Three Fiber for the 3D hero, Supabase or Firebase for products, orders and leads, EmailJS/Formspree for email backup. Deployable on Vercel or Netlify. Clean, commented, modular code.

BUSINESS DETAILS (fill in):
- Business name: Manakamana Flora Farm
- Location: Hattigauda, Kathmandu, Nepal
- WhatsApp number for orders and chat: [+977-XXXXXXXXXX]
- Phone: [ ]   Email: [ ]
- Opening hours: [e.g. Sun–Fri, 7:00 AM – 6:00 PM]
- Delivery areas & charges: [ ]
- Logo: [upload or generate a simple leaf + "Manakamana Flora Farm" wordmark]
```
