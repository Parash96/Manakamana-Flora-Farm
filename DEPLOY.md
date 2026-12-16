# Putting the shop online (owner's guide)

> **Hosting on Cloudflare instead of Vercel?** Do steps 1 to 4 below, then follow [DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md) instead of step 5.

This guide takes you from nothing to a live shop. It needs about an hour. You will create three free accounts in your own name: **Supabase** (stores the products, orders and photos), **Vercel** (runs the website) and **Telegram** (sends you an alert for every order). Do the steps in order and keep a notes file open: you will copy several values from one place to another.

> **Order matters.** The website reads its products when it is built. Set up Supabase and put the settings into Vercel *before* the first deploy (steps 1 to 4), or the first build will fail or show an empty shop.

## 1. Create the Supabase project

1. Go to supabase.com, sign up, and click **New project**.
2. Name it `manakamana-flora-farm`. Choose a strong database password and save it in your notes. Pick the region closest to Nepal (Singapore or Mumbai if offered). Click **Create new project** and wait a minute or two.
3. In the left menu open **SQL Editor** and click **New query**.
4. On your computer open the file `supabase/migrations/0001_init.sql` from this project, copy all of it, paste it into the editor and click **Run**. You should see "Success". This creates the tables for products, orders, enquiries and settings.
5. In the left menu open **Storage** and click **New bucket**. Name it exactly `products` and switch on **Public bucket** (so customers can see the photos). Click **Create**.
6. Open **Project Settings, then API**. Copy two things into your notes:
   - **Project URL** (starts with `https://` and ends with `.supabase.co`). This is `SUPABASE_URL`.
   - the **service_role** key (the long secret one, not the "anon" key). This is `SUPABASE_SERVICE_KEY`. Keep it secret: anyone who has it can read and change everything.

## 2. Put the starter products into Supabase

Your developer can do this in one command, from the project folder, with the two values from step 1:

```bash
SUPABASE_URL='https://xxxx.supabase.co' SUPABASE_SERVICE_KEY='your-service-key' npm run seed:supabase
```

It adds the starter plants, supplies and settings. It never overwrites anything you already changed, so running it twice is safe. (To start over, add `-- --force`.) In Supabase, **Table Editor, products** should now list the plants.

## 3. Create the Telegram bot

1. In Telegram, search for **@BotFather** and open the chat. Send `/newbot`.
2. Give the bot a name (for example "Manakamana Orders") and a username ending in `bot`.
3. BotFather replies with a **token**, a long text like `123456789:AA...`. This is `TELEGRAM_BOT_TOKEN`. Save it in your notes.
4. Now find your **chat ID**. Open your new bot in Telegram and send it any message, for example "hello".
5. In a browser, open `https://api.telegram.org/bot<TOKEN>/getUpdates`, replacing `<TOKEN>` with your token (keep the word `bot` before it). You will see text containing `"chat":{"id":123456789`. That number is `TELEGRAM_CHAT_ID`. (If you want alerts in a group, add the bot to the group, send a message there, and use the group's id, which starts with `-`.)

## 4. Make an admin password and a session secret

Your developer runs these on their computer:

```bash
npm run hash-password -- 'your-long-password'    # prints the value for ADMIN_PASSWORD_HASH
openssl rand -base64 48                          # prints the value for SESSION_SECRET
```

Choose a long password only you know. Do not reuse one from another site.

## 5. Put the project on Vercel

1. Put the project on GitHub (your developer can do this) and sign in at vercel.com with GitHub.
2. Click **Add New, then Project**, choose the repository and click **Import**.
3. Before you click Deploy, open **Environment Variables** and add every row below. Type the name exactly as shown.

| Name | What it is | Where to get it |
|---|---|---|
| `DATA_STORE` | tells the shop to use Supabase | type `supabase` |
| `SUPABASE_URL` | your Supabase project address | step 1.6 |
| `SUPABASE_SERVICE_KEY` | secret key the website uses to read and write the data | step 1.6 (service_role) |
| `ADMIN_PASSWORD_HASH` | your admin password, scrambled | step 4 (paste it exactly) |
| `SESSION_SECRET` | secret used to sign your admin login | step 4 |
| `TELEGRAM_BOT_TOKEN` | lets the shop send you alerts | step 3 |
| `TELEGRAM_CHAT_ID` | where the alerts go | step 3 |
| `SITE_URL` | your public address, for Google and for social cards | for now the Vercel address, for example `https://manakamana.vercel.app`; change it to your own domain in step 8. No slash at the end. |

4. Click **Deploy**. When it finishes, open the address Vercel shows you.

The site runs in Vercel's Singapore region (`sin1`, set in `vercel.json`) to sit next to a Singapore Supabase project. If you picked Mumbai for Supabase in step 1, change `"sin1"` to `"bom1"` in `vercel.json` before deploying.

Vercel also runs a small daily check (`/api/health`) that keeps the free Supabase project from going to sleep. You do not have to do anything for it.

## 6. Add your details in the admin

1. Go to `/admin` on your site and log in with the password from step 4.
2. Open **Settings** and fill in: the **WhatsApp number** (a Nepali mobile such as 98XXXXXXXX; press **Test WhatsApp** to check it opens your chat), your phone, email, address and map search text, opening hours, and your Facebook, Instagram and TikTok links if you have them. Anything you leave blank is simply not shown to customers. These changes appear on the next page load, with no new deploy.
3. Add FAQ answers (English and Nepali) if you want the chat to answer common questions, and a seasonal offer if you have one.

## 7. Send a test alert

Still in **Settings**, press **Send test alert**. A message should arrive in Telegram within seconds. If it does not, check `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Vercel (Project, Settings, Environment Variables), then redeploy. Then place one test order yourself on the shop and check that the alert, and the order in **Admin, Orders**, both appear. Change the order status to cancelled afterwards.

## 8. Your own domain

1. Buy a domain (for example manakamanaflorafarm.com.np) from a registrar. A `.com.np` name is registered through Nepal's registry, so allow a few days.
2. In Vercel open the project, **Settings, Domains**, add your domain and follow the instructions it shows (it tells you the exact records to enter at your registrar).
3. Change `SITE_URL` to `https://your-domain` in Vercel's environment variables and **redeploy**, so Google sees the right addresses.

## Good to know

- **Never set `TELEGRAM_STUB_FILE` on Vercel.** It is for local testing only (the app ignores it in production, but leave it out).
- **Node version:** the seed command needs Node 22.18 or newer on the computer that runs it.

- **Changing environment variables** in Vercel only takes effect after a redeploy (Deployments, the three dots, Redeploy).
- **Logging out does not cancel a stolen login.** If you think someone else has seen your admin session, change `SESSION_SECRET` in Vercel and redeploy: that signs everyone out, including you.
- **Prices** in the starter catalog are reference prices (marked in admin). Confirm each one by saving the product; see [OWNER-CHECKLIST.md](OWNER-CHECKLIST.md).
- **Backups:** Supabase's free plan keeps no downloadable backups. Once in a while use **Table Editor, products, Export** to save a copy.
