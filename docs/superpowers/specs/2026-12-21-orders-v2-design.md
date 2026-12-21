# Orders v2: eSewa QR, distance delivery fee, order confirmation, owner WhatsApp alert, admin stats, hero copy

Approved by the captain in conversation on 2026-12-21.

## Intent
Customers in Pokhara should be able to order, see exactly what they'll pay (plants + delivery), pay by eSewa or cash, and get a clear on-site confirmation with an order number. The owner should learn about every order on their own WhatsApp automatically, with the customer's phone number to call or WhatsApp them, and see how the business is doing in admin. Everything must cost the owner nothing to run.

## Goals
1. **Payment options:** Cash on Delivery and eSewa only. Remove Bank Transfer (and the bank-details block in checkout, order page and admin Settings). Khalti is already gone; legacy Khalti/Bank Transfer orders must still render in admin and on order pages.
2. **eSewa via QR (for now):** the owner uploads their eSewa merchant QR in Admin → Settings (existing "manual" eSewa mode in src/lib/paymentMode.ts). When eSewa is chosen, the order confirmation shows the QR, a **Download QR** button (saves the image; works on phones), the eSewa ID with a copy button, the **exact amount** (plants + delivery), and the **order number to put in the remarks**. The owner confirms payment with the existing **Mark paid** button in admin. The existing ePay v2 online flow stays in code, switched on only when ESEWA_ENV=live + keys are set later (no change needed now).
3. **Order confirmed page:** after placing an order, the customer sees an on-site "Order confirmed" screen with the **order number**, items, delivery charge, vehicle, total, payment instructions (QR for eSewa / "pay cash on delivery"), and the nursery's phone. **No WhatsApp redirect and no pre-typed customer WhatsApp message.**
4. **Owner WhatsApp alert, automatic and free:** on every new order the server sends a WhatsApp message to the owner's own number through **CallMeBot** (free; owner activates once and gets an apikey). Message: order number, customer name, **customer phone** as a `tel:` link and a `https://wa.me/<number>` link, delivery address + map pin link, vehicle (bike/car + reason), items with options and quantities, delivery charge, total, payment method. Config via Worker secrets `CALLMEBOT_PHONE` and `CALLMEBOT_APIKEY` (never NEXT_PUBLIC). Missing config or a CallMeBot failure must never fail or delay the order (fire-and-forget with waitUntil / timeout; log only). Every order is still saved and visible in admin.
5. **Delivery fee by distance, Pokhara only:**
   - Checkout gets a map (Leaflet + OpenStreetMap tiles, free) where the customer drops a pin or taps "Use my location"; the typed address field stays as the human-readable address.
   - Road distance from the nursery (src/config/site.ts NURSERY_GEO 28.1928, 84.019) to the pin, computed **server-side** with a free routing service (OSRM public server or OpenRouteService free key; straight-line × 1.3 fallback when routing fails).
   - **Pokhara only:** pins outside Pokhara Metropolitan City are rejected with a clear message (polygon from OpenStreetMap, simplified, bundled as a static file; or a radius fallback documented in the plan).
   - **Vehicle rule (aggregate over the whole cart):** each product option carries a delivery load tag the owner sets in admin: `heavy` | `pot` | `small` | `none`. Plants' fixed options default: pot-big → heavy, pot-small → pot, bag-small and bag-big-7in → small. Supplies default by owner tagging (e.g. 25 kg soil and large pots → heavy, empty pots → pot, fertiliser/compost packs → small, tools → none). **Car** if any heavy item, or total pot quantity > 4, or total small quantity > 10; otherwise **bike**. The reason is recorded (e.g. "Car: 2 big pots").
   - **Fee = base + per-km × distance** for the chosen vehicle; defaults Bike Rs 50 + Rs 25/km, Car Rs 150 + Rs 60/km, all four editable in Admin → Settings. Rounded to the nearest Rs 5 (first mate's call). The server recomputes the fee on order creation (never trusts the client) and stores distance, vehicle, reason, fee and the pin on the order.
   - Customer sees vehicle, distance and charge before placing the order; total includes it.
6. **Admin:**
   - **Sales summary** on the dashboard: order count and revenue for Today / This week / This month / This year, with a switch, plus a small bar chart over the period. Revenue = paid orders (eSewa verified or Mark paid); unpaid total shown alongside. Cancelled orders excluded. Nepal time (Asia/Kathmandu) for day boundaries.
   - **Orders list:** show the latest 7; a **See more** button at the bottom loads older orders (7 more each time, or all; first mate's call: 7 more per click).
   - **Mark paid** stays as it is.
7. **Hero:** remove the eyebrow "Plant nursery · Chauthe, Pokhara". Add, below the buttons, a short welcome paragraph (EN + NE in src/i18n/dict.ts): "We grow plants of every size, from seasonal blooms to fruit trees. Order online for delivery anywhere in Pokhara, or visit our nursery in Chauthe. Our team will help you find the right plant for your home or garden."

## Non-goals
- No paid services (no Meta WhatsApp Business Platform, no BSP, no paid maps or SMS).
- No automatic WhatsApp to customers.
- No delivery outside Pokhara; no real-time Pathao/inDrive API integration.
- No change to the ePay v2 code path beyond what removing Bank Transfer requires.

## Anti-goals
- An order failing or hanging because CallMeBot or the routing service is down.
- A customer being charged a delivery fee the server didn't compute.
- Breaking display of old orders (Khalti, Bank Transfer, no delivery fields).
- Leaking the owner's CallMeBot apikey or phone to the browser.

## Constraints
- Next.js 16.5 on Cloudflare Workers via OpenNext; Supabase with JSONB `data` columns (no migrations needed for new order/settings fields). Protected files (README.md AGENTS.md package.json package-lock.json next.config.ts vercel.json tsconfig.json) — adding a dependency (leaflet) needs the first mate to edit package.json with the captain's OK (granted with this design).
- Bilingual EN/NE for all customer-facing text.
- OSM tile usage policy: attribution shown, no bulk use.

## Approaches considered
- WhatsApp: Meta Cloud API (official, automatic to customers, but needs a second number + per-message cost) — rejected by captain (no paid, no second number). WhatsApp Web automation of the personal number — rejected (against WhatsApp terms, ban risk, can't run on Workers). **Chosen:** CallMeBot to owner only + on-site confirmation for customers.
- eSewa: ePay v2 auto-open (needs live keys the captain doesn't have yet) vs **QR now (chosen)**, ePay later by config.
- Delivery fee: flat zones vs **distance + vehicle (chosen)** vs live Pathao/inDrive quotes (no public API).

## Owner setup needed (captain)
1. Upload the eSewa merchant QR in Admin → Settings.
2. Activate CallMeBot: save +34 644 66 32 62 (check callmebot.com for the current number), send "I allow callmebot to send me messages", receive the apikey; first mate sets the two Worker secrets.
3. Tag supplies options' delivery load in Admin (plants default automatically).
4. Check the delivery rates in Admin → Settings.
