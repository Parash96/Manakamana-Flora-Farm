import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/leads/route";
import { GET } from "@/app/api/health/route";
import { __setStoreForTests, getStore } from "@/data/store";
import { sendTelegram } from "@/lib/telegram";
import { post, setupStore } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
const tg = vi.mocked(sendTelegram);

const lead = (over: Record<string, unknown> = {}) => ({
  name: "Hari",
  phone: "9801234567",
  productId: "p1",
  topic: "plant",
  question: "Is it pet safe?",
  transcript: [{ role: "user", text: "hi" }],
  lang: "en",
  hp: "",
  elapsedMs: 10_000,
  ...over,
});

let ctx: Awaited<ReturnType<typeof setupStore>>;
beforeEach(async () => {
  ctx = await setupStore();
  tg.mockReset();
  tg.mockResolvedValue({ ok: true });
});
afterEach(() => ctx.cleanup());

describe("POST /api/leads", () => {
  it("422 without a phone", async () => {
    const res = await POST(post("/api/leads", lead({ phone: "" })));
    expect(res.status).toBe(422);
    expect((await res.json()).errors.phone).toBeTruthy();
  });

  it("saves, alerts, and returns a waUrl containing the lead message", async () => {
    const s = await ctx.store.getSettings();
    await ctx.store.saveSettings({ ...s, whatsapp: "9779812345678" });
    const res = await POST(post("/api/leads", lead()));
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(decodeURIComponent(j.waUrl)).toContain("Rose — Is it pet safe?");
    const leads = await ctx.store.listLeads();
    expect(leads).toHaveLength(1);
    expect(leads[0].phone).toBe("+9779801234567");
    expect(leads[0].telegramSent).toBe(true);
    expect(tg).toHaveBeenCalledTimes(1);
    expect(tg.mock.calls[0][0]).toContain("Rose");
  });

  it("still 201 when Telegram fails", async () => {
    tg.mockResolvedValue({ ok: false });
    expect((await POST(post("/api/leads", lead()))).status).toBe(201);
    expect((await ctx.store.listLeads())[0].telegramSent).toBe(false);
  });

  it("413 when too large; 422 for over-long productId; unknown productId is not stored", async () => {
    expect((await POST(post("/api/leads", lead({ pad: "x".repeat(70_000) })))).status).toBe(413);
    expect((await POST(post("/api/leads", lead({ productId: "p".repeat(65) })))).status).toBe(422);
    expect((await POST(post("/api/leads", lead({ productId: "nope" })))).status).toBe(201);
    expect((await ctx.store.listLeads())[0].productId).toBeUndefined();
  });

  it("413 for a chunked body without content-length, cancelling the stream early", async () => {
    let pulled = 0;
    const chunk = new TextEncoder().encode("x".repeat(10_000));
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        pulled++;
        if (pulled > 100) c.close();
        else c.enqueue(chunk);
      },
    }, { highWaterMark: 0 });
    const req = new Request("http://localhost/api/leads", {
      method: "POST",
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect((await POST(req)).status).toBe(413);
    expect(pulled).toBeLessThan(20);
  });

  it("413 for a Devanagari body over 64 KB bytes but under 64K chars", async () => {
    const big = lead({ question: "नमस्ते".repeat(5000) }); // ~30K chars, ~90 KB
    const noHeader = new Request("http://localhost/api/leads", { method: "POST", body: JSON.stringify(big) });
    noHeader.headers.delete("content-length");
    expect((await POST(noHeader)).status).toBe(413);
  });

  it("202 for elapsedMs under 3000", async () => {
    expect((await POST(post("/api/leads", lead({ elapsedMs: 1000 })))).status).toBe(202);
    expect(await ctx.store.listLeads()).toHaveLength(0);
  });

  it("202 for honeypot, 429 after 10 per hour", async () => {
    expect((await POST(post("/api/leads", lead({ hp: "x" })))).status).toBe(202);
    expect(await ctx.store.listLeads()).toHaveLength(0);
    for (let i = 0; i < 10; i++) expect((await POST(post("/api/leads", lead()))).status).toBe(201);
    expect((await POST(post("/api/leads", lead()))).status).toBe(429);
  });
});

describe("POST /api/leads quota", () => {
  it("a 422 does not consume rate-limit quota", async () => {
    for (let i = 0; i < 12; i++) expect((await POST(post("/api/leads", lead({ phone: "" })))).status).toBe(422);
    for (let i = 0; i < 10; i++) expect((await POST(post("/api/leads", lead()))).status).toBe(201);
  });
});

describe("GET /api/health", () => {
  it("200 ok", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
  it("503 when the store throws", async () => {
    __setStoreForTests({ getSettings: () => Promise.reject(new Error("down")) } as never);
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false });
  });
});

describe("getStore singleton", () => {
  it("lives on globalThis", () => {
    expect((globalThis as { __mffStore?: unknown }).__mffStore).toBe(getStore());
  });
});
