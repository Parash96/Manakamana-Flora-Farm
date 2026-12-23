# Owner alerts + "I've paid" eSewa report — design (approved 2026-12-23)

## Intent
The owner wants to know at once that an order came in, and for eSewa (paid by QR, no merchant keys) that the
money arrived, so they can check the order and start packing. eSewa's own payment notice shows amount and
payer but not which order, so the customer reports their eSewa transaction code against the order.

## Goals
1. New-order alert to the owner on every order:
   - WhatsApp via the existing CallMeBot `sendOwnerAlert` (unchanged; switches on when CALLMEBOT_PHONE +
     CALLMEBOT_APIKEY are set — CallMeBot sign-up is currently "full").
   - **Email** via the existing `sendMail` (Brevo is live) to `OWNER_ALERT_EMAIL` env, else `Settings.email`.
     Same content as the WhatsApp text (reuse `buildOwnerAlert`), subject `New order <id> — Rs <total>`.
     Email is sent whenever a recipient exists, even when WhatsApp is configured (backup).
2. "I've paid" box on the order-confirmed page (`/[lang]/order/[id]`) for **eSewa orders paid by QR** only
   (the manual-pay path, `order.payment === "eSewa"` and not a gateway order; not COD, not already paid):
   "Paid? Enter your eSewa transaction code" + input + "I've paid" button (EN + NE copy).
3. Report endpoint stores `order.paymentReport = { code, reportedAt, count }` and sends a second owner alert
   (WhatsApp + email, same channels): `💳 <id>: customer says paid, code <code>, Rs <total>` + name + phone.
4. Admin → Orders shows "Payment reported · code <code>" next to the existing Mark paid control.
5. Customer sees "Thanks — we'll confirm your payment shortly" after reporting (and on reload).

## Non-goals / anti-goals
- Never marks an order paid automatically. Only the owner's existing Mark paid does (`manualPayment`).
- No eSewa merchant API verification (no keys).
- No change to CallMeBot behaviour or to the eSewa ePay gateway path.

## Constraints / guards
- Order ids are sequential and the order page is public by id, so the report must prove the reporter placed
  the order: the orders API sets an httpOnly, SameSite=Lax, signed cookie (`mff_orders`, HMAC from
  SESSION_SECRET with purpose "orders") holding the last ≤10 order ids this browser placed, ~30 days. The
  report endpoint accepts if that cookie covers the order OR the logged-in customer (`getCustomer`) owns it
  (`order.customerId`). Otherwise 403, and the page hides the box.
- Code: trim, uppercase, `^[A-Z0-9]{6,30}$`; else 400 with a friendly message.
- At most 3 reports per order (`count`); same code again = no new alert; 4th = 429.
- Alerts are best effort through `after()` and never fail the request (same as today).
- Secrets server-only. Free services only. Protected files untouched (package.json etc.); no new deps.
- Home page stays ISR; order page may stay dynamic as now.

## Approaches considered
- A) New-order email only — owner matches amount/name in eSewa app; ambiguous with equal totals.
- **B) A + customer-entered transaction code (chosen)** — makes matching exact; optional for the customer.
- C) WhatsApp only — blocked until CallMeBot reopens.

## Left to the builder
Exact component placement under the QR card, admin badge styling (match existing PaymentStatus),
dictionary key names, store method name for saving the report (both stores: memory/json and supabase JSONB).
