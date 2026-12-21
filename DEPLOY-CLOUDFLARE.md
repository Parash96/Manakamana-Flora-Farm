# Deploying to Cloudflare (Workers Free plan)

The shop runs on Cloudflare Workers through [OpenNext](https://opennext.js.org/cloudflare). Everything it
uses is on Cloudflare's free plan and needs **no payment method**: one Worker, static assets, a KV
namespace (page cache), a D1 database (cache tags for admin edits) and one Cron Trigger. Supabase and
Telegram stay as in [DEPLOY.md](DEPLOY.md) steps 1 to 4.

> **Never add a card or upgrade to Workers Paid.** On the free plan, going over a limit makes requests
> fail for the rest of the day; it never bills. Do not enable R2: it asks for a payment method.

## One-time setup

1. Do [DEPLOY.md](DEPLOY.md) steps 1 to 4 (Supabase, seed, Telegram, password and session secret).
2. Log in to Cloudflare (free account): `npx wrangler login`
3. Create the cache stores and paste each printed `id` into `wrangler.jsonc`:
   ```bash
   npx wrangler kv namespace create NEXT_INC_CACHE_KV      # -> kv_namespaces[0].id
   npx wrangler d1 create manakamana-flora-farm-tags       # -> d1_databases[0].database_id
   ```
4. Set the secrets (each command asks for the value):
   ```bash
   for s in SUPABASE_URL SUPABASE_SERVICE_KEY ADMIN_USERNAME ADMIN_PASSWORD_HASH ADMIN_EMAIL SESSION_SECRET TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID RESEND_API_KEY RESEND_FROM; do npx wrangler secret put $s; done
   ```
   Optional, for a free WhatsApp message to the owner on every new order (CallMeBot): save the CallMeBot number in your phone, send it "I allow callmebot to send me messages", and it replies with an apikey. Then `npx wrangler secret put CALLMEBOT_PHONE` (your number with country code, e.g. +9779800000000) and `npx wrangler secret put CALLMEBOT_APIKEY`. Without them nothing is sent; orders and Telegram alerts are unaffected.
5. The build reads products from Supabase and bakes the public address into the pages, so create
   `.env.production.local` (git-ignored) with:
   ```
   DATA_STORE=supabase
   SUPABASE_URL=...
   SUPABASE_SERVICE_KEY=...
   SITE_URL=https://manakamana-flora-farm.<your-subdomain>.workers.dev
   ```
   and set the same `SITE_URL` in `wrangler.jsonc` → `vars`. `npx wrangler whoami` / the first deploy shows your `workers.dev` subdomain.

## Deploy

```bash
npm run deploy        # build, fill the page cache, upload
npm run cf:preview    # optional: run locally in Cloudflare's runtime first (needs .dev.vars, see .dev.vars.example)
```

## eSewa payments

Customers who pick eSewa at checkout are sent to eSewa's page to log in and pay, then return to their order page.

- **Test mode:** `ESEWA_ENV=test` uses eSewa's public sandbox (product code `EPAYTEST`). Outside production it is the default; **in production it must be set explicitly**: with `ESEWA_ENV` unset a production deploy keeps online eSewa **off** and eSewa becomes a manual payment (see "Manual payment details" below), so real customers never reach the sandbox. **Setting `ESEWA_ENV` (with keys, for live) turns the online flow back on.** Orders already saved as manual stay manual.
  No real money moves, and paid orders show a **TEST** badge in the admin. Sandbox login: ID `9711111111`, password `Test@123`, token `123456`.
- **Live mode:** register as a merchant with eSewa (merchant onboarding gives you a product/merchant code and a secret key). Then:
  ```bash
  npx wrangler secret put ESEWA_PRODUCT_CODE
  npx wrangler secret put ESEWA_SECRET_KEY
  ```
  and set `"ESEWA_ENV": "live"` in `wrangler.jsonc` → `vars`. If live mode is on but a key is missing, online eSewa stays off and eSewa works as a manual payment (below). For `cf:preview` put the values in `.dev.vars`.
- Every payment is confirmed server-side with eSewa's status API before an order is marked paid; the redirect alone is never trusted.
- Delivery is not charged online: only the plants subtotal is paid through eSewa.

## Manual payment details (bank / mobile banking QR, personal eSewa)

No gateway or keys needed. In the admin: **Settings → Payment details**. For bank transfer and eSewa you can enter the account details and upload a QR image (for the bank, your Fonepay / NepalPay merchant QR, so customers can pay from any mobile banking app), and switch each block on or off. A block only shows when its switch is on and the account number / ID is filled in; change it any time, no deploy needed.

- After ordering, the customer sees the details, a copy button, the plants subtotal to pay (delivery is charged by distance and paid separately) and "use your order ID as the payment remark". You check your bank / eSewa app and mark the order paid in the admin.
- eSewa uses these details only while the online gateway is not configured. An order is online only if it was saved with gateway data; manual orders are never pushed online later.
- Nothing from these settings is put in the WhatsApp order message (that message goes from the customer to you).
- QR images must be uploaded through the admin (links to other sites are rejected).

## What differs from Vercel

- **Photo uploads:** Workers cannot run `sharp`, so the admin's browser makes the 480/960/1600 px
  versions (WebP, or JPEG where the browser cannot encode WebP) and a 1200x630 `-og.jpg` share card.
  The server only checks the files' headers and stores them in Supabase.
- **Share images:** plant pages use their photo's `-og.jpg` crop instead of a generated card (the card
  renderer is too big and too CPU-heavy for the free plan). Starter photos' crops are in
  `public/img/products`; after `npm run images`, run `npm run og-crops`.
- **Daily health check:** a Cron Trigger (`custom-worker.js`) calls `/api/health` at 06:00 UTC so Supabase never pauses.
- **Home page** refreshes every 15 minutes (was 5) to stay well inside KV's 1,000 free writes a day.

## Free-plan limits to know

| | Free allowance | This site |
|---|---|---|
| Worker requests | 100,000 / day | page views that are not plain files |
| CPU per request | 10 ms | prerendered pages are served from cache; shop/admin pages render live |
| Worker size | 3 MiB compressed | about 1.7 MiB |
| Static files | unlimited requests | images, fonts, JS, CSS |
| KV | 100,000 reads, 1,000 writes / day | page cache |
| D1 | 5 M reads, 100,000 writes / day | cache tags |

Customer sign-in and sign-up each run one scrypt password hash, which can use more than 10 ms of CPU. Test log in on the deployed site after each deploy; if it fails with error 1102, tell your developer (the hash cost can be lowered without breaking existing accounts).

If live pages ever fail with error 1102 (CPU limit), that is the 10 ms limit, not a bill: tell your developer.

## Custom domain

Add the domain to Cloudflare (free plan), then in the Worker open **Settings, Domains & Routes, Add
custom domain**. Update `SITE_URL` in both `wrangler.jsonc` and `.env.production.local`, then deploy again.

## Admin sign-in, forgot password and email (Resend)

The admin signs in with a **username and password**. The account (username, email, password hash) lives in
the database table `admin_credentials` once the owner has changed anything (Settings > Account, or a
password reset). Until then the Worker uses the secrets as the starting point:

| Secret | Meaning |
|---|---|
| `ADMIN_USERNAME` | sign-in name. Leave it unset to use `admin`. |
| `ADMIN_PASSWORD_HASH` | `npm run hash-password -- '<12+ character password>'` |
| `ADMIN_EMAIL` | where reset links go. Without it "Forgot password" sends nothing (the page still shows the same neutral message and the server logs a warning). |
| `RESEND_API_KEY` | API key from [resend.com](https://resend.com) (free plan is enough) |
| `RESEND_FROM` | sender, e.g. `Plant House <admin@yourdomain.com>`. Default `onboarding@resend.dev`, which **only delivers to the email address of your own Resend account**. To send to any other address, verify a domain in Resend and use an address on it. |
| `SITE_URL` | **required in production**: reset links are built from it, never from the request. If it is unset nothing is sent. |

**Once a record exists in the database the secrets above are ignored for sign-in** (so a reset really
retires the old password). Changing the password, from Settings > Account or a reset link, signs every
other device out.

**Deploy order (do not skip):**
1. Supabase > SQL editor > run `supabase/migrations/0002_admin_auth.sql` (additive: one new table, nothing existing is touched).
2. Set the new secrets (`ADMIN_EMAIL`, `RESEND_API_KEY`, optionally `ADMIN_USERNAME`, `RESEND_FROM`).
3. `npm run deploy`.

If the code is deployed before step 1 it still works: a missing table is treated as "no account saved yet"
and the secrets are used. Any other database error blocks sign-in on purpose instead of falling back.

Reset links expire after 30 minutes and work once. Limits: 3 reset requests per hour per IP, 3 reset emails per hour in total, 5 reset submissions per hour per IP, 5 sign-in attempts per 15 minutes per IP.
In development (no `RESEND_API_KEY`) the email, with its link, is written to `.data/mail.log` instead of being sent.

## Customer accounts (sign up, log in, forgot password, Google)

Customers log in with their email address and a password (at least 8 characters) or with Google. Orders placed while logged in are kept under "My orders". Everything here is free-plan.

1. **Database:** run `supabase/migrations/0003_customers.sql` in the Supabase SQL editor **before** deploying. Until it is run, the account pages say "not available" and checkout keeps working as a guest.
2. **Email (Brevo, free: 300 emails a day):** create a Brevo account, verify a sender address (Senders & IP > Senders), and create an API key (SMTP & API > API keys). Then:
   `npx wrangler secret put BREVO_API_KEY`, `npx wrangler secret put BREVO_SENDER_EMAIL` (the verified address) and optionally `BREVO_SENDER_NAME`.
   - **Turn off Brevo's "Authorized IPs" restriction** (Security > Authorized IPs). Cloudflare Workers call from changing IP addresses, so with the restriction on every call fails with 401 "unrecognised IP".
   - Mail sent from a gmail.com (or other free-mail) sender through Brevo often lands in spam. The site already says "check your spam folder"; a sender on your own domain is better.
   - The site stops sending after 250 account emails in 24 hours, so nobody can use up the 300 a day.
   - If `BREVO_API_KEY` is not set, `RESEND_API_KEY` is used instead; with neither, forgot-password tells people to contact you.
3. **Google sign-in (optional, free):** in Google Cloud Console create an OAuth consent screen (external) and an OAuth client of type "Web application" with the authorised redirect URI `SITE_URL/api/auth/google/callback` (exactly, e.g. `https://plant-house-manakamana-nursery.parash96.workers.dev/api/auth/google/callback`). Then `npx wrangler secret put GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The "Continue with Google" button appears only when both are set.
4. **Links in emails** are built from `SITE_URL` (in `wrangler.jsonc` vars), never from the request. Change it when you get a custom domain, and update the Google redirect URI.
5. **Session secret:** the login cookie is signed with a key derived from `SESSION_SECRET` (separate from the admin's). Set `CUSTOMER_SESSION_SECRET` (32+ characters) only if you want a dedicated one.
6. **Admin:** Admin > Customers lists accounts and can email a password-reset link. (There is no "set a temporary password": a password the admin could see is worse than a reset link.)

Local development: with no `BREVO_API_KEY` the verify and reset emails, with their links, are written to `.data/mail.log`.
