// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword, DUMMY_HASH, SCRYPT_DEFAULT } from "@/lib/auth";
import { clientIp } from "@/lib/clientIp";
import { safeNext } from "@/lib/safeNext";
import { sendMail, mailConfigured } from "@/lib/mail";

describe("password hashing (shared by admin and customers)", () => {
  it("still writes and verifies today's 3-part form", () => {
    const h = hashPassword("pw-one-2-3");
    expect(h.split("$")).toHaveLength(3);
    expect(verifyPassword("pw-one-2-3", h)).toBe(true);
    expect(verifyPassword("pw-one-2-4", h)).toBe(false);
  });
  it("accepts the versioned scrypt$N$r$p$salt$hash form, so cost can be tuned later", () => {
    const h = hashPassword("pw", { N: 1024, r: 8, p: 1 });
    expect(h).toMatch(/^scrypt\$1024\$8\$1\$/);
    expect(verifyPassword("pw", h)).toBe(true);
    expect(verifyPassword("nope", h)).toBe(false);
    const sameCostLegacy = hashPassword("pw", { ...SCRYPT_DEFAULT });
    expect(verifyPassword("pw", sameCostLegacy)).toBe(true);
  });
  it("refuses absurd or malformed costs instead of burning CPU or memory", () => {
    expect(verifyPassword("x", "scrypt$1073741824$8$1$AAAA$AAAA")).toBe(false);
    expect(verifyPassword("x", "scrypt$1000$8$1$AAAA$AAAA")).toBe(false); // not a power of two
    expect(verifyPassword("x", "scrypt$16$8$AAAA$AAAA")).toBe(false); // wrong number of parts
    expect(verifyPassword("x", "bcrypt$a$b")).toBe(false);
  });
  it("the dummy hash is a constant, well-formed hash that matches nothing", () => {
    expect(DUMMY_HASH.startsWith("scrypt$")).toBe(true);
    expect(Buffer.from(DUMMY_HASH.split("$")[2], "base64")).toHaveLength(64);
    expect(verifyPassword("", DUMMY_HASH)).toBe(false);
    expect(verifyPassword("password", DUMMY_HASH)).toBe(false);
  });
});

describe("clientIp", () => {
  const req = (h: Record<string, string>) => new Request("http://x", { headers: h });
  it("prefers cf-connecting-ip, which a client cannot forge on Cloudflare", () => {
    expect(clientIp(req({ "cf-connecting-ip": "5.5.5.5", "x-forwarded-for": "6.6.6.6, 7.7.7.7" }))).toBe("5.5.5.5");
  });
  it("falls back to the first x-forwarded-for entry, then 'local'", () => {
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 7.7.7.7" }))).toBe("6.6.6.6");
    expect(clientIp(req({}))).toBe("local");
  });
});

describe("safeNext (open-redirect guard)", () => {
  it("keeps same-site relative paths", () => {
    expect(safeNext("/checkout", "en")).toBe("/checkout");
    expect(safeNext("/ne/account?x=1", "ne")).toBe("/ne/account?x=1");
  });
  it.each(["//evil.com", "https://evil.com", "http://evil.com/x", "/\\evil.com", "\\\\evil", "javascript:alert(1)", "evil.com", "", "/%2F/evil.com", "/%5Cevil.com", "/a\nb", "/ok:\\x"])(
    "rejects %j",
    (bad) => {
      expect(safeNext(bad, "en")).toBe("/account");
      expect(safeNext(bad, "ne")).toBe("/ne/account");
    },
  );
  it("rejects non-strings and very long values", () => {
    expect(safeNext(undefined, "en")).toBe("/account");
    expect(safeNext(["/a"], "en")).toBe("/account");
    expect(safeNext("/" + "a".repeat(400), "en")).toBe("/account");
  });
});

describe("mail providers", () => {
  const mail = { to: "a@b.co", subject: "Hi", text: "Body with link" };
  afterEach(() => {
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_SENDER_EMAIL;
    delete process.env.BREVO_SENDER_NAME;
    delete process.env.RESEND_API_KEY;
    vi.restoreAllMocks();
  });
  it("sends through Brevo: POST /v3/smtp/email, api-key header, sender + to + textContent", async () => {
    process.env.BREVO_API_KEY = "k-brevo";
    process.env.BREVO_SENDER_EMAIL = "shop@example.com";
    process.env.BREVO_SENDER_NAME = "The Nursery";
    const f = vi.fn(async () => new Response(JSON.stringify({ messageId: "<1>" }), { status: 201 }));
    expect(await sendMail(mail, { fetch: f as unknown as typeof fetch })).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "api-key": "k-brevo", "content-type": "application/json", accept: "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { email: "shop@example.com", name: "The Nursery" },
      to: [{ email: "a@b.co" }],
      subject: "Hi",
      textContent: "Body with link",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it("any non-2xx or network error is a failure, and the body/token are not logged", async () => {
    process.env.BREVO_API_KEY = "k-brevo";
    process.env.BREVO_SENDER_EMAIL = "shop@example.com";
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendMail(mail, { fetch: (async () => new Response("unrecognised IP", { status: 401 })) as unknown as typeof fetch })).toEqual({ ok: false });
    expect(await sendMail(mail, { fetch: (async () => { throw new Error("boom"); }) as unknown as typeof fetch })).toEqual({ ok: false });
    expect(JSON.stringify(err.mock.calls)).not.toContain("Body with link");
    expect(JSON.stringify(err.mock.calls)).not.toContain("k-brevo");
  });
  it("Brevo without a sender address is a failure, not a bad request", async () => {
    process.env.BREVO_API_KEY = "k-brevo";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn();
    expect(await sendMail(mail, { fetch: f as unknown as typeof fetch })).toEqual({ ok: false });
    expect(f).not.toHaveBeenCalled();
  });
  it("falls back to Resend when only RESEND_API_KEY is set", async () => {
    process.env.RESEND_API_KEY = "k-resend";
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendMail(mail, { fetch: f as unknown as typeof fetch })).toEqual({ ok: true });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("https://api.resend.com/emails");
  });
  it("mailConfigured: true in dev, key required in production", () => {
    expect(mailConfigured()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(mailConfigured()).toBe(false);
    process.env.BREVO_API_KEY = "k";
    expect(mailConfigured()).toBe(true);
    vi.unstubAllEnvs();
  });
});
