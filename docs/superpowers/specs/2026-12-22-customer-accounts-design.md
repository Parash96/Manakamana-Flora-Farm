# Customer accounts: email login, Google sign-in, order history, personalised plants

Approved by the captain in conversation on 2026-12-22.

## Intent
Let customers create an account so the nursery remembers them: every order placed while logged in is kept in their order history, and returning customers see plants picked for them from what they've bought. Everything must be free to run.

## Decisions (captain)
- **Username = email address.** Sign up with email + password (+ name and phone, phone pre-fills checkout). Also **"Continue with Google"**.
- **Forgot password → reset link by email.** Email sending through **Brevo** free tier (300/day) HTTP API, sender = an address the owner verifies in Brevo (no custom domain needed).
- Personalised featured plants for customers with past orders; save order history for every logged-in customer.

## Goals
1. **Sign up / log in / log out** (EN + NE pages under /[lang]/account): email + password (min 8 chars; scrypt hashing like src/lib/auth.ts; reuse its helpers, don't copy). Email is normalised (trim, lower-case) and unique. Session = signed JWT httpOnly cookie `mff_customer` (separate secret purpose from admin's `mff_admin`; Secure, SameSite=Lax, 30 days). Rate-limit login and signup per IP and per email (existing src/lib/rateLimit.ts).
2. **Email verification:** after signup, send a verify link (single-use, 24 h, stored hashed). Unverified accounts can log in and order, but **past orders are only auto-linked by email after verification** (prevents someone registering another person's email to read their history).
3. **Forgot password:** enter email → always respond "If an account exists, we've sent a link" (no account enumeration) → single-use token, 1 h expiry, stored hashed → set new password → all sessions for that account invalidated (session version counter). Admin can also trigger a reset email / set a temporary password for a customer (small admin addition).
4. **Google sign-in:** OAuth 2.0 authorization-code flow with PKCE + state, server-side token exchange, read verified email from the ID token (verify with Google's JWKS via jose). Link to an existing email account when the Google email is verified and matches. Enabled only when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are set; otherwise the button is hidden.
5. **Order history:** orders placed while logged in store `customerId` on the order. "My orders" page lists the customer's orders (number, date, items, total incl. delivery via orderTotal, payment status, order status) with a link to each order page. **Link past orders:**
   - automatic: verified email matches the order's email (case-insensitive);
   - claim: enter an order number **plus its exact total** (rate-limited, 5 tries / 15 min per account) → links that order and, if it has a phone, other orders with the same phone are NOT auto-linked (phone unverified).
6. **Checkout:** logged-in customers get name/phone/email pre-filled; the order gets `customerId`. Guest checkout stays exactly as today.
7. **Personalised featured plants** on the home page for logged-in customers with ≥1 linked order: a "Picked for you" row (in-stock plants from the categories they buy most, excluding products they already bought, up to 8) and a "Buy again" row (their past products, in stock). Logged-out or no-history visitors see the current Featured grid unchanged. Rendered without hurting the static home page (client island fetching /api/account/recommendations after load, or a server component in a dynamic segment — builder's call, keep LCP unchanged).
8. **Header:** account icon/link (Log in / My account), EN + NE.
9. **Admin:** Customers list (email, name, phone, verified, orders count, created) with "Send reset email"; order detail shows the linked customer.

## Non-goals
- SMS/OTP, paid email, custom domain, social logins other than Google, wishlists sync, loyalty points.

## Anti-goals
- Anyone reading another person's orders/address (by registering their email, guessing order numbers, or enumerating accounts).
- Passwords or tokens stored in plain text; reset tokens reusable or long-lived.
- Breaking guest checkout, the public order page privacy, or the home page's static performance.
- A Brevo or Google outage breaking login/checkout (they only affect email sending / Google button).

## Constraints
- Next.js 16.5 on Cloudflare Workers via OpenNext; Supabase tables with JSONB `data` (new tables need a migration file in supabase/migrations/ — the first mate applies it to the live database with the captain's OK). Local dev store (src/data/localStore) must support the same operations.
- New secrets (server-only): CUSTOMER_SESSION_SECRET (or derive from existing secret with a separate purpose), BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIC_SITE_URL for links. Document in .env.example + DEPLOY-CLOUDFLARE.md. Features degrade gracefully when unset (no email → show "contact us to reset"; no Google → hide button).
- Protected files untouched; no new npm dependencies unless the first mate approves (jose already present; use fetch for Brevo and Google).

## Owner setup (captain)
1. Brevo: free account → verify sender email → create API key.
2. Google Cloud: OAuth consent screen (external, app name, support email) → OAuth client (Web) with redirect URI https://plant-house-manakamana-nursery.parash96.workers.dev/api/auth/google/callback → client ID + secret.
3. First mate sets the secrets with wrangler and applies the migration.
