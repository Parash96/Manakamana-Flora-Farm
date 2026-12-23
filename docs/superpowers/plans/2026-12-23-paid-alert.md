# Owner alerts + "I've paid" eSewa report — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Email the owner on every new order (WhatsApp too when CallMeBot is configured), and let an eSewa-QR customer report their transaction code, which reaches the owner and shows in admin.

**Architecture:** A small `notifyOwner` fan-out (WhatsApp via existing CallMeBot + email via existing `sendMail`) used by the orders API and a new payment-report API. A signed `mff_orders` cookie proves which browser placed an order. The report is stored on the order (`paymentReport`) and never changes paid state.

**Tech Stack:** Next.js 16 app router on Cloudflare Workers (OpenNext), TypeScript, vitest + Testing Library, jose (already a dep), Supabase JSONB / json store.

**Spec:** `docs/superpowers/specs/2026-12-23-paid-alert-design.md`

## Global Constraints
- No new dependencies; never edit README.md, AGENTS.md, package.json, package-lock.json, next.config.ts, vercel.json, tsconfig.json.
- Alerts are best effort via `after()`; they never fail or slow the customer's request.
- Never set `manualPayment` or `paymentStatus` from the report path.
- Code rule: `code.trim().toUpperCase()` must match `^[A-Z0-9]{6,30}$`.
- Max 3 accepted reports per order; resubmitting the stored code returns ok without a new alert.
- Cookie `mff_orders`: httpOnly, Secure in production, SameSite=Lax, path `/`, max-age 30 days, ≤10 newest ids, HS256 with key = HMAC-SHA256(SESSION_SECRET, "orders").
- Email recipient: `process.env.OWNER_ALERT_EMAIL` else `Settings.email`; none → skip silently.
- Every new UI string in both `en` and `ne` dictionaries.

## Review Focus
1. Customer opens the order link on another phone (no cookie, not logged in) → no box; POST returns 403.
2. Owner already pressed Mark paid, or order is COD / gateway eSewa / cancelled → no box; POST returns 409.
3. Code typed with spaces or lowercase (" 0abc 123 ") → whitespace removed inside too, uppercased, accepted.
4. No email recipient and no CallMeBot config → order and report still succeed, nothing thrown.
5. Order page HTML must never be shared between browsers (it now depends on cookies) → page stays dynamic, no `revalidate`.

---

### Task 1: Owner notification fan-out + new-order email

**Files:**
- Modify: `src/lib/ownerAlert.ts` (extract `sendOwnerWhatsApp`)
- Create: `src/lib/ownerNotify.ts`
- Modify: `src/app/api/orders/route.ts:127-140`
- Docs: `.env.example` (OWNER_ALERT_EMAIL), `wrangler.jsonc` comment
- Test: `src/__tests__/ownerNotify.test.ts`, keep `src/__tests__/ownerAlert.test.ts` green

**Interfaces:**
- Produces: `sendOwnerWhatsApp(text: string, env: OwnerAlertEnv, doFetch?: typeof fetch): Promise<void>` (never rejects; `sendOwnerAlert(order, env, f)` becomes `sendOwnerWhatsApp(buildOwnerAlert(order), env, f)`).
- Produces: `notifyOwner(msg: { subject: string; text: string }, deps?: { settingsEmail?: string; env?: NodeJS.ProcessEnv; fetch?: typeof fetch; sendMail?: typeof sendMail }): Promise<void>` — sends WhatsApp and email in parallel, never rejects.
- Produces: `newOrderSubject(order: Order): string` → `` `New order ${order.id} — ${formatNpr(orderTotal(order), "en")}` ``.

- [ ] Step 1: tests in `ownerNotify.test.ts`: `notifyOwner sends email to OWNER_ALERT_EMAIL when set`, `falls back to settingsEmail`, `skips email when neither set`, `calls CallMeBot only when both CALLMEBOT vars set`, `resolves even when sendMail and fetch throw`.
- [ ] Step 2: run `npx vitest run src/__tests__/ownerNotify.test.ts` → FAIL.
- [ ] Step 3: implement; in the orders route replace the `sendOwnerAlert` block with `after(notifyOwner({ subject: newOrderSubject(order), text: buildOwnerAlert(order) }, { settingsEmail: (await store.getSettings()).email }))`, keeping the existing try/catch shape. Add an api.orders test asserting the alert is scheduled with that subject.
- [ ] Step 4: `npx vitest run` → all pass.
- [ ] Step 5: commit `alerts: email the owner on every new order (WhatsApp when configured)`.

### Task 2: Placed-orders cookie

**Files:**
- Create: `src/lib/placedOrders.ts`
- Modify: `src/app/api/orders/route.ts` (set cookie on the success response)
- Test: `src/__tests__/placedOrders.test.ts`

**Interfaces:**
- Produces: `PLACED_COOKIE = "mff_orders"`; `signPlacedOrders(ids: string[]): Promise<string>`; `readPlacedOrders(cookie: string | null | undefined): Promise<string[]>` (bad/expired/unsigned → `[]`); `withPlacedOrder(existing: string | undefined, id: string): Promise<string>` (prepends, de-dupes, keeps 10).
- Produces: `canReportFor(order: Order, req: { placed: string[]; customerId?: string }): boolean` — true if `placed` includes `order.id` or `order.customerId === customerId`.

- [ ] Step 1: tests: `round-trips ids`, `rejects a cookie signed with another key`, `keeps the 10 newest`, `tampered value → []`, `canReportFor true by cookie / by customer / false otherwise`, and an api.orders test that a successful POST sets `mff_orders` containing the new id with HttpOnly and SameSite=Lax.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement with jose `SignJWT`/`jwtVerify` like `customerSession.ts`; when SESSION_SECRET is missing, sign/read return `""`/`[]` (feature off, never throws).
- [ ] Step 4: `npx vitest run` → pass.
- [ ] Step 5: commit `orders: remember which orders this browser placed`.

### Task 3: Stored payment report

**Files:**
- Modify: `src/data/types.ts` (`Order.paymentReport?: PaymentReport`), `src/data/schemas.ts`, `src/data/store.ts` + memory/json store + `src/data/supabaseStore.ts`
- Create: `src/lib/paymentReport.ts`
- Test: `src/__tests__/paymentReport.test.ts`, store tests alongside the existing `setManualPayment` ones

**Interfaces:**
- Produces: `type PaymentReport = { code: string; reportedAt: string; count: number }`.
- Produces: `normalizeEsewaCode(raw: unknown): string | null` (strip all whitespace, uppercase, apply the Global regex).
- Produces: `canShowReportBox(order: Order): boolean` — `order.payment === "eSewa" && !isOnlineOrder(order) && !order.manualPayment && order.status !== "cancelled"`.
- Produces: `nextReport(prev: PaymentReport | undefined, code: string, now: Date): { report: PaymentReport; alert: boolean } | { error: "limit" }` — same code as prev → `{ report: prev, alert: false }`; `prev.count >= 3` → `{ error: "limit" }`; else count+1, alert true.
- Produces: store method `setPaymentReport(id: string, report: PaymentReport): Promise<Order | null>`.

- [ ] Step 1: tests: `normalizeEsewaCode(" 0abc 123 ") === "0ABC123"`, `rejects "abc" and "0ABC-123"`, `nextReport` cases (first, same code, new code, 4th → limit), `canShowReportBox` false for COD / marked paid / cancelled / gateway eSewa, store round-trip in both stores.
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: `npx vitest run` → pass.
- [ ] Step 5: commit `orders: store a customer's eSewa payment report`.

### Task 4: Report API

**Files:**
- Create: `src/app/api/orders/[id]/payment-report/route.ts`
- Modify: `src/lib/ownerAlert.ts` (add `buildPaymentReportAlert`)
- Test: `src/__tests__/api.paymentReport.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `POST /api/orders/:id/payment-report` with JSON `{ code: string }` → 200 `{ ok: true, code }` | 400 `{ error: "invalid" }` | 403 `{ error: "forbidden" }` | 404 | 409 `{ error: "not-eligible" }` | 429 `{ error: "limit" }` (also 429 from the existing `rateLimit` per IP via `clientIp`).
- Produces: `buildPaymentReportAlert(order: Order, code: string): string` → first line `` `💳 ${order.id}: customer says paid` `` then `Code: <code>`, `Amount: <total>`, name, phone (same formatting as `buildOwnerAlert`); subject `` `Payment reported ${order.id} — ${total}` ``.

- [ ] Step 1: tests covering every status above, that `notifyOwner` is called once for a new code and not for a repeat, and that `manualPayment`/`paymentStatus` are unchanged after a 200.
- [ ] Step 2: run → FAIL. Step 3: implement (auth via `readPlacedOrders(cookie)` + `customerFromRequest(req)` + `canReportFor`). Step 4: pass.
- [ ] Step 5: commit `orders: customers can report their eSewa transaction code`.

### Task 5: "I've paid" box + admin badge

**Files:**
- Create: `src/components/checkout/PaymentReportBox.tsx`
- Modify: `src/app/[lang]/order/[id]/page.tsx`, `src/components/checkout/OrderThanks.tsx` (render under the manual-pay card), `src/app/admin/_components/PaymentStatus.tsx` or `OrdersList.tsx`, en/ne dictionaries
- Test: `src/__tests__/paymentReportBox.test.tsx`, admin list test

**Interfaces:**
- Consumes: `canShowReportBox`, `readPlacedOrders`, `getCustomer`, `canReportFor`, the API from Task 4.
- Produces: `<PaymentReportBox lang orderId reported?: string />`; page passes it only when `canShowReportBox(order) && canReportFor(...)`.

Copy (EN / NE):
- label "Paid? Enter your eSewa transaction code" / "भुक्तानी गर्नुभयो? आफ्नो eSewa कारोबार कोड लेख्नुहोस्"
- button "I've paid" / "मैले तिरेँ"
- done "Thanks — we'll confirm your payment shortly. Code: {code}" / "धन्यवाद — हामी छिट्टै तपाईंको भुक्तानी पुष्टि गर्नेछौं। कोड: {code}"
- invalid "That code doesn't look right — use letters and numbers only (6–30)." / "कोड मिलेन — अक्षर र अंक मात्र (६–३० वटा) प्रयोग गर्नुहोस्।"
- limit "Too many tries — please call us." / "धेरै पटक प्रयास भयो — कृपया हामीलाई फोन गर्नुहोस्।"
- admin badge "Payment reported · code {code}"

- [ ] Step 1: tests: box hidden for COD / no cookie; submit shows the done text; invalid shows the error; admin row shows the badge text.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: `npx vitest run` + `npm run build` (check /en and /ne still ISR 15 min; order page dynamic).
- [ ] Step 5: commit `orders: "I've paid" box and admin payment-report badge`.
