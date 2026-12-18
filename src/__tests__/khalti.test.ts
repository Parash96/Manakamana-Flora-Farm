import { afterEach, describe, expect, it, vi } from "vitest";
import { getKhaltiConfig, initiatePayment, lookupPayment, toPaisa, KHALTI_MIN_PAISA, type KhaltiConfig } from "@/lib/khalti";
import { goToKhalti, isKhaltiPaymentUrl } from "@/lib/khaltiClient";

const cfg: KhaltiConfig = { env: "test", secretKey: "sekret-key", baseUrl: "https://dev.khalti.com/api/v2" };
const reply = (status: number, body: unknown) => vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getKhaltiConfig", () => {
  it("needs a secret key in every mode (there is no public sandbox key)", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("KHALTI_SECRET_KEY", "");
    expect(getKhaltiConfig()).toBeNull();
    vi.stubEnv("KHALTI_SECRET_KEY", "k");
    expect(getKhaltiConfig()).toMatchObject({ env: "test", baseUrl: "https://dev.khalti.com/api/v2" });
  });
  it("live uses khalti.com", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("KHALTI_ENV", "LIVE");
    vi.stubEnv("KHALTI_SECRET_KEY", "k");
    expect(getKhaltiConfig()).toMatchObject({ env: "live", baseUrl: "https://khalti.com/api/v2" });
  });
  it("fails closed in production unless KHALTI_ENV is set explicitly and SITE_URL is real", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("KHALTI_SECRET_KEY", "k");
    vi.stubEnv("SITE_URL", "https://shop.example");
    expect(getKhaltiConfig()).toBeNull();
    vi.stubEnv("KHALTI_ENV", "live");
    expect(getKhaltiConfig()?.env).toBe("live");
    vi.stubEnv("SITE_URL", "");
    expect(getKhaltiConfig()).toBeNull();
    vi.stubEnv("SITE_URL", "https://shop.example");
    vi.stubEnv("KHALTI_SECRET_KEY", "");
    expect(getKhaltiConfig()).toBeNull();
  });
});

describe("initiatePayment", () => {
  const opts = {
    purchaseOrderId: "MFF-20261219-0001-1",
    purchaseOrderName: "Order",
    amountPaisa: 20000,
    returnUrl: "https://shop.example/api/payments/khalti/return?oid=MFF-20261219-0001",
    websiteUrl: "https://shop.example",
    customer: { name: "Sita", phone: "9812345678", email: "s@x.np" },
  };
  it("posts the documented request shape with the Key header", async () => {
    const f = reply(200, { pidx: "P1", payment_url: "https://test-pay.khalti.com/?pidx=P1", expires_at: "x", expires_in: 1800 });
    vi.stubGlobal("fetch", f);
    const r = await initiatePayment(cfg, opts);
    expect(r).toEqual({ kind: "ok", pidx: "P1", paymentUrl: "https://test-pay.khalti.com/?pidx=P1" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://dev.khalti.com/api/v2/epayment/initiate/");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Key sekret-key");
    expect(JSON.parse(init.body as string)).toEqual({
      return_url: opts.returnUrl,
      website_url: opts.websiteUrl,
      amount: 20000,
      purchase_order_id: opts.purchaseOrderId,
      purchase_order_name: "Order",
      customer_info: { name: "Sita", phone: "9812345678", email: "s@x.np" },
    });
  });
  it("refuses amounts under the minimum without calling Khalti", async () => {
    const f = reply(200, {});
    vi.stubGlobal("fetch", f);
    expect(await initiatePayment(cfg, { ...opts, amountPaisa: KHALTI_MIN_PAISA - 1 })).toEqual({ kind: "too-small" });
    expect(f).not.toHaveBeenCalled();
    expect((await initiatePayment(cfg, { ...opts, amountPaisa: KHALTI_MIN_PAISA }).catch(() => null))?.kind).toBeDefined();
  });
  it("maps Khalti's amount validation error to too-small", async () => {
    vi.stubGlobal("fetch", reply(400, { amount: ["Amount should be greater than Rs. 10, that is 1000 paisa."], error_key: "validation_error" }));
    expect((await initiatePayment(cfg, opts)).kind).toBe("too-small");
  });
  it("401 is a config problem: logged without the key, never an ok", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", reply(401, { detail: "Invalid token.", status_code: 401 }));
    expect(await initiatePayment(cfg, opts)).toEqual({ kind: "config" });
    expect(err).toHaveBeenCalled();
    expect(JSON.stringify(err.mock.calls)).not.toContain("sekret-key");
  });
  it("other failures (5xx, timeout, odd body) are unavailable", async () => {
    vi.stubGlobal("fetch", reply(500, {}));
    expect((await initiatePayment(cfg, opts)).kind).toBe("unavailable");
    vi.stubGlobal("fetch", () => Promise.reject(new DOMException("t", "TimeoutError")));
    expect((await initiatePayment(cfg, opts)).kind).toBe("unavailable");
    vi.stubGlobal("fetch", reply(200, { pidx: "P" })); // no payment_url
    expect((await initiatePayment(cfg, opts)).kind).toBe("unavailable");
  });
});

describe("lookupPayment", () => {
  const completed = { pidx: "P1", total_amount: 20000, status: "Completed", transaction_id: "TX1", fee: 0, refunded: false };
  const look = (status: number, body: unknown, expected = 20000) => {
    vi.stubGlobal("fetch", reply(status, body));
    return lookupPayment(cfg, "P1", expected);
  };
  it("posts our pidx to /epayment/lookup/", async () => {
    const f = reply(200, completed);
    vi.stubGlobal("fetch", f);
    await lookupPayment(cfg, "P1", 20000);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://dev.khalti.com/api/v2/epayment/lookup/");
    expect(JSON.parse(init.body as string)).toEqual({ pidx: "P1" });
  });
  it("Completed with the right amount is the only success", async () => {
    expect(await look(200, completed)).toEqual({ kind: "complete", transactionId: "TX1" });
  });
  it("Completed with a different amount, a refunded flag, or no transaction id is not a success", async () => {
    expect(await look(200, { ...completed, total_amount: 1000 })).toEqual({ kind: "not-paid" });
    expect(await look(200, { ...completed, refunded: true })).toEqual({ kind: "not-paid" });
    expect(await look(200, { ...completed, transaction_id: null })).toEqual({ kind: "pending" });
  });
  it("maps every documented status", async () => {
    expect(await look(200, { ...completed, status: "Pending" })).toEqual({ kind: "pending" });
    expect(await look(200, { ...completed, status: "Initiated" })).toEqual({ kind: "pending" });
    expect(await look(200, { ...completed, status: "Refunded" })).toEqual({ kind: "refunded" });
    expect(await look(200, { ...completed, status: "Partially Refunded" })).toEqual({ kind: "refunded" });
    expect(await look(400, { ...completed, status: "Expired" })).toEqual({ kind: "not-paid" });
    expect(await look(400, { ...completed, status: "User canceled" })).toEqual({ kind: "not-paid" });
    expect(await look(200, { ...completed, status: "Something new" })).toEqual({ kind: "pending" }); // hold unknown statuses
  });
  it("a Completed body on a non-2xx answer is not trusted", async () => {
    expect(await look(400, completed)).toEqual({ kind: "not-paid" });
  });
  it("unknown pidx is not-paid; 401 is config; 5xx / network are unavailable (never failed)", async () => {
    expect(await look(404, { detail: "Not found.", error_key: "validation_error" })).toEqual({ kind: "not-paid" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await look(401, { detail: "Invalid token." })).toEqual({ kind: "config" });
    expect(await look(502, "bad")).toEqual({ kind: "unavailable" });
    vi.stubGlobal("fetch", () => Promise.reject(new Error("net")));
    expect(await lookupPayment(cfg, "P1", 20000)).toEqual({ kind: "unavailable" });
  });
});

describe("helpers", () => {
  it("converts rupees to paisa", () => {
    expect(toPaisa(200)).toBe(20000);
    expect(toPaisa(99.5)).toBe(9950);
  });
  it("only follows https khalti.com URLs in the browser", () => {
    expect(isKhaltiPaymentUrl("https://test-pay.khalti.com/?pidx=x")).toBe(true);
    expect(isKhaltiPaymentUrl("https://pay.khalti.com/?pidx=x")).toBe(true);
    for (const bad of ["http://pay.khalti.com/", "https://evil.example/", "https://khalti.com.evil.example/", "javascript:alert(1)", "", null, 3]) {
      expect(isKhaltiPaymentUrl(bad)).toBe(false);
    }
    expect(goToKhalti("https://evil.example/")).toBe(false);
  });
});
