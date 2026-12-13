import { describe, expect, it, vi } from "vitest";
import { sendTelegram } from "@/lib/telegram";

describe("sendTelegram stub file", () => {
  it("appends the text to TELEGRAM_STUB_FILE (no network, no token needed) only when set", async () => {
    const { mkdtemp, readFile } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const file = join(await mkdtemp(join(tmpdir(), "mff-tg-")), "sub", "telegram.log");
    vi.stubEnv("TELEGRAM_STUB_FILE", file);
    try {
      expect(await sendTelegram("order MFF-1")).toEqual({ ok: true });
      expect(await readFile(file, "utf8")).toContain("order MFF-1");
    } finally {
      vi.unstubAllEnvs();
    }
    expect(await sendTelegram("later")).toEqual({ ok: false });
  });
});

describe("sendTelegram stub guards", () => {
  it("ignores TELEGRAM_STUB_FILE in production and on Vercel (real send path is used)", async () => {
    const { mkdtemp, readFile } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const file = join(await mkdtemp(join(tmpdir(), "mff-tg-")), "t.log");
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    for (const env of [{ NODE_ENV: "production" }, { VERCEL: "1" }]) {
      vi.stubEnv("TELEGRAM_STUB_FILE", file);
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
      try {
        expect(await sendTelegram("real", { fetch: f, token: "T", chatId: "C" })).toEqual({ ok: true });
        expect(await sendTelegram("no deps")).toEqual({ ok: false }); // no token: not swallowed by the stub
      } finally {
        vi.unstubAllEnvs();
      }
    }
    expect(f).toHaveBeenCalledTimes(2);
    await expect(readFile(file, "utf8")).rejects.toThrow();
  });

  it("returns ok:false when the stub file cannot be written", async () => {
    vi.stubEnv("TELEGRAM_STUB_FILE", "/dev/null/cannot/write.log");
    try {
      expect(await sendTelegram("x")).toEqual({ ok: false });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("sendTelegram", () => {
  it("returns ok:false when fetch rejects", async () => {
    const f = vi.fn().mockRejectedValue(new Error("boom"));
    expect(await sendTelegram("hi", { fetch: f, token: "T", chatId: "C" })).toEqual({ ok: false });
  });
  it("returns ok:false on non-2xx", async () => {
    const f = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    expect(await sendTelegram("hi", { fetch: f, token: "T", chatId: "C" })).toEqual({ ok: false });
  });
  it("posts plain text without parse_mode and returns ok:true", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    expect(await sendTelegram("hi", { fetch: f, token: "T", chatId: "C" })).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.telegram.org/botT/sendMessage");
    const body = JSON.parse(init.body);
    expect(body).toEqual({ chat_id: "C", text: "hi" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it("skips fetch when credentials are missing", async () => {
    const f = vi.fn();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    vi.stubEnv("TELEGRAM_CHAT_ID", "");
    expect(await sendTelegram("hi", { fetch: f })).toEqual({ ok: false });
    expect(f).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
  it("aborts after 5 s", async () => {
    vi.useFakeTimers();
    const f = vi.fn((_u: string, init: RequestInit) =>
      new Promise((_, rej) => init.signal!.addEventListener("abort", () => rej(new Error("aborted")))),
    );
    const p = sendTelegram("hi", { fetch: f as never, token: "T", chatId: "C" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(await p).toEqual({ ok: false });
    vi.useRealTimers();
  });
});
