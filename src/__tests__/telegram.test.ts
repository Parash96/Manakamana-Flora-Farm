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
