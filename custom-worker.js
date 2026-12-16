// Cloudflare Worker entry: the OpenNext-built Next.js app plus a daily Cron Trigger.
// The cron calls /api/health so the free Supabase project sees activity and is never paused
// (Supabase pauses free projects after a week without use). Replaces vercel.json's cron.
import handler from "./.open-next/worker.js";

export default {
  fetch: handler.fetch,
  async scheduled(_event, env, ctx) {
    const origin = (env.SITE_URL || "https://localhost").replace(/\/+$/, "");
    const res = await handler.fetch(new Request(`${origin}/api/health`), env, ctx);
    if (!res.ok) throw new Error(`health check failed: ${res.status}`);
  },
};
