import { afterEach, describe, expect, it, vi } from "vitest";
import { sendGreenApi, whatsappChatIds } from "@/lib/greenApi";

const env = { GREENAPI_API_URL: "https://7103.api.greenapi.com//", GREENAPI_ID_INSTANCE: "7103000001", GREENAPI_API_TOKEN: "SECRET/tok", OWNER_WHATSAPP_TO: "9801069699" };
const okRes = () => new Response(JSON.stringify({ idMessage: "X" }), { status: 200 });
afterEach(() => vi.restoreAllMocks());

describe("whatsappChatIds", () => {
  it("normalises, de-dupes, drops junk and landlines, trims to 3", () => {
    expect(whatsappChatIds("+9779801069699, 9779801069699, 9801069699")).toEqual(["9779801069699@c.us"]);
    expect(whatsappChatIds("junk, 061-520000, 9801069699")).toEqual(["9779801069699@c.us"]);
    expect(whatsappChatIds("9801000001;9801000002\n9801000003,9801000004")).toHaveLength(3);
    expect(whatsappChatIds(undefined)).toEqual([]);
  });
  it("keeps a number with spaces and reads Devanagari digits", () => {
    expect(whatsappChatIds("+977 980 1069699")).toEqual(["9779801069699@c.us"]);
    expect(whatsappChatIds("९८०१०६९६९९")).toEqual(["9779801069699@c.us"]);
  });
});

describe("sendGreenApi", () => {
  it("POSTs chatId and message once per recipient to the instance URL", async () => {
    const f = vi.fn().mockImplementation(async () => okRes());
    await sendGreenApi("hello", { ...env, OWNER_WHATSAPP_TO: "9801000001, 9801000002" }, f as never);
    expect(f).toHaveBeenCalledTimes(2);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://7103.api.greenapi.com/waInstance7103000001/sendMessage/SECRET%2Ftok");
    expect(init.method).toBe("POST");
    expect(init.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ chatId: "9779801000001@c.us", message: "hello" });
  });
  it("skips unless fully and safely configured", async () => {
    const f = vi.fn();
    for (const bad of [{}, { ...env, GREENAPI_API_TOKEN: "" }, { ...env, OWNER_WHATSAPP_TO: "junk" }, { ...env, GREENAPI_API_URL: "http://x.example" }, { ...env, GREENAPI_API_URL: "nonsense" }, { ...env, GREENAPI_ID_INSTANCE: "12ab" }]) {
      await sendGreenApi("t", bad, f as never);
    }
    expect(f).not.toHaveBeenCalled();
  });
  it("resolves on fetch failure and masks the token in the log", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendGreenApi("t", env, vi.fn().mockRejectedValue(new Error("boom https://x/SECRET/tok")) as never)).resolves.toBeUndefined();
    expect(JSON.stringify(err.mock.calls)).not.toContain("SECRET");
  });
  it("logs only the status for a non-2xx or an answer without idMessage", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await sendGreenApi("t", env, vi.fn().mockResolvedValue(new Response("quota SECRET/tok", { status: 466 })) as never);
    await sendGreenApi("t", env, vi.fn().mockResolvedValue(new Response("{}", { status: 200 })) as never);
    expect(err).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(err.mock.calls)).toContain("466");
    expect(JSON.stringify(err.mock.calls)).not.toContain("SECRET");
  });
  it("gives up after the timeout", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn((_u: string, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener("abort", () => rej(new Error("aborted")))));
    const p = sendGreenApi("t", env, f as never);
    await vi.advanceTimersByTimeAsync(10100);
    await expect(p).resolves.toBeUndefined();
    vi.useRealTimers();
  });
});
