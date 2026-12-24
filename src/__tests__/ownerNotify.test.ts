import { describe, expect, it, vi } from "vitest";
import { notifyOwner } from "@/lib/ownerNotify";

const msg = { subject: "S", text: "T" };
const ok = () => vi.fn().mockResolvedValue(new Response("Message queued"));

describe("notifyOwner", () => {
  it("sends email to OWNER_ALERT_EMAIL when set", async () => {
    const sendMail = vi.fn().mockResolvedValue({ ok: true });
    await notifyOwner(msg, { env: { OWNER_ALERT_EMAIL: "o@x.com" }, settingsEmail: "s@x.com", sendMail, fetch: ok() as never });
    expect(sendMail).toHaveBeenCalledWith({ to: "o@x.com", subject: "S", text: "T" });
  });
  it("falls back to settingsEmail", async () => {
    const sendMail = vi.fn().mockResolvedValue({ ok: true });
    await notifyOwner(msg, { env: {}, settingsEmail: "s@x.com", sendMail });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "s@x.com" }));
  });
  it("skips email when neither set", async () => {
    const sendMail = vi.fn();
    await notifyOwner(msg, { env: {}, sendMail });
    expect(sendMail).not.toHaveBeenCalled();
  });
  it("calls CallMeBot only when both vars set", async () => {
    const f = ok();
    await notifyOwner(msg, { env: { CALLMEBOT_PHONE: "+977" }, sendMail: vi.fn(), fetch: f as never });
    expect(f).not.toHaveBeenCalled();
    await notifyOwner(msg, { env: { CALLMEBOT_PHONE: "+977", CALLMEBOT_APIKEY: "k" }, sendMail: vi.fn(), fetch: f as never });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("also sends through Green-API when configured", async () => {
    const f = ok();
    f.mockImplementation(async () => new Response(JSON.stringify({ idMessage: "1" })));
    await notifyOwner(msg, {
      env: { OWNER_ALERT_EMAIL: "o@x.com", CALLMEBOT_PHONE: "+977", CALLMEBOT_APIKEY: "k", GREENAPI_API_URL: "https://a.example", GREENAPI_ID_INSTANCE: "1", GREENAPI_API_TOKEN: "t", OWNER_WHATSAPP_TO: "9801069699" },
      sendMail: vi.fn().mockResolvedValue({ ok: true }),
      fetch: f as never,
    });
    const urls = f.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.startsWith("https://api.callmebot.com"))).toBe(true);
    expect(urls).toContain("https://a.example/waInstance1/sendMessage/t");
  });
  it("resolves even when sendMail and fetch throw", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("x"));
    const f = vi.fn().mockRejectedValue(new Error("y"));
    await expect(
      notifyOwner(msg, { env: { OWNER_ALERT_EMAIL: "o@x.com", CALLMEBOT_PHONE: "1", CALLMEBOT_APIKEY: "k" }, sendMail, fetch: f as never }),
    ).resolves.toBeUndefined();
  });
});
