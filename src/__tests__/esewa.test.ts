import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkStatus,
  esewaSign,
  getEsewaConfig,
  newTransactionUuid,
  orderIdFromUuid,
  parseAmount,
  safeEqual,
  verifyReturnData,
} from "@/lib/esewa";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const cfg = () => getEsewaConfig()!;

async function returnData(over: Record<string, unknown> = {}, opts: { sign?: boolean } = {}) {
  const obj: Record<string, unknown> = {
    transaction_code: "0LD5CEH",
    status: "COMPLETE",
    total_amount: "1,000.0",
    transaction_uuid: "MFF-20261218-0001-1-abc123",
    product_code: "EPAYTEST",
    signed_field_names: "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names",
    ...over,
  };
  const names = String(obj.signed_field_names).split(",");
  obj.signature =
    opts.sign === false ? "AAAA" : await esewaSign(names.map((n) => `${n}=${obj[n]}`).join(","), "8gBm/:&EnhH.1/q");
  return btoa(JSON.stringify(obj));
}

describe("eSewa signature", () => {
  it("matches eSewa's published sample (HMAC-SHA256, base64) with the UAT key", async () => {
    // eSewa's docs sample; also cross-checked with `openssl dgst -sha256 -hmac`.
    expect(await esewaSign("total_amount=110,transaction_uuid=241028,product_code=EPAYTEST", "8gBm/:&EnhH.1/q")).toBe(
      "i94zsd3oXF6ZsSr/kGqT4sSzYQzjj1W/waxjWyRwaME=",
    );
    expect(await esewaSign("total_amount=100,transaction_uuid=11-201-13,product_code=EPAYTEST", "8gBm/:&EnhH.1/q")).toBe(
      "5DZywcrTKD0gia/rsSMcrRHmJl+4Tbol6S+lWgdJ94E=",
    );
  });
  it("compares in constant-time style and handles different lengths", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("eSewa config", () => {
  it("defaults to the sandbox in test mode", () => {
    vi.stubEnv("ESEWA_ENV", "");
    vi.stubEnv("ESEWA_PRODUCT_CODE", "");
    vi.stubEnv("ESEWA_SECRET_KEY", "");
    expect(cfg()).toMatchObject({ env: "test", productCode: "EPAYTEST" });
  });
  it("in production an unset ESEWA_ENV fails closed; an explicit test or live opts in", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ESEWA_ENV", "");
    vi.stubEnv("ESEWA_PRODUCT_CODE", "");
    vi.stubEnv("ESEWA_SECRET_KEY", "");
    expect(getEsewaConfig()).toBeNull();
    vi.stubEnv("ESEWA_ENV", "test");
    expect(getEsewaConfig()).toMatchObject({ env: "test" });
  });
  it("fails closed in live mode when a key is missing", () => {
    vi.stubEnv("ESEWA_ENV", "live");
    vi.stubEnv("ESEWA_PRODUCT_CODE", "NP-ES-X");
    vi.stubEnv("ESEWA_SECRET_KEY", "");
    expect(getEsewaConfig()).toBeNull();
    vi.stubEnv("ESEWA_SECRET_KEY", "k");
    expect(getEsewaConfig()).toMatchObject({ env: "live", productCode: "NP-ES-X" });
  });
});

describe("transaction uuid and amounts", () => {
  it("round-trips the order id and is unguessable", () => {
    const a = newTransactionUuid("MFF-20261218-0001", 2);
    expect(a).toMatch(/^MFF-20261218-0001-2-[0-9a-f]{6}$/);
    expect(orderIdFromUuid(a)).toBe("MFF-20261218-0001");
    expect(newTransactionUuid("MFF-20261218-0001", 2)).not.toBe(a);
    expect(orderIdFromUuid("MFF-20261218-0001-1")).toBeNull(); // no random part
    expect(orderIdFromUuid("../MFF-20261218-0001-1-aa")).toBeNull();
  });
  it("parses eSewa amounts with a thousands comma", () => {
    expect(parseAmount("1,000.0")).toBe(1000);
    expect(parseAmount("250")).toBe(250);
    expect(parseAmount("abc")).toBeNaN();
  });
});

describe("verifyReturnData", () => {
  it("accepts correctly signed data", async () => {
    expect(await verifyReturnData(await returnData(), cfg())).toMatchObject({ status: "COMPLETE", transaction_uuid: "MFF-20261218-0001-1-abc123" });
  });
  it("accepts base64 whose '+' became a space in the query string", async () => {
    // find a payload whose base64 contains '+'
    let raw = "";
    for (let i = 0; i < 200 && !raw.includes("+"); i++) raw = await returnData({ transaction_code: `~~?>${i}>>?` });
    expect(raw).toContain("+");
    expect(await verifyReturnData(raw.replace(/\+/g, " "), cfg())).not.toBeNull();
  });
  it("rejects tampered signature, wrong product code, missing fields and junk", async () => {
    expect(await verifyReturnData(await returnData({}, { sign: false }), cfg())).toBeNull();
    expect(await verifyReturnData(await returnData({ total_amount: "5" }).then((r) => r.slice(0, -4) + "AAAA"), cfg())).toBeNull();
    expect(await verifyReturnData(await returnData({ product_code: "OTHER" }), cfg())).toBeNull();
    expect(
      await verifyReturnData(await returnData({ signed_field_names: "transaction_code,total_amount,transaction_uuid,product_code,signed_field_names" }), cfg()),
    ).toBeNull(); // status not signed
    expect(await verifyReturnData("not base64 !!", cfg())).toBeNull();
    expect(await verifyReturnData(btoa("[1,2]"), cfg())).toBeNull();
    expect(await verifyReturnData(null, cfg())).toBeNull();
  });
});

describe("checkStatus", () => {
  const stub = (res: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(res));
  const json = (b: unknown) => () => Promise.resolve(new Response(JSON.stringify(b), { status: 200 }));
  it("COMPLETE with matching total is complete", async () => {
    stub(json({ status: "COMPLETE", total_amount: "200.0", ref_id: "R1" }));
    expect(await checkStatus(cfg(), "u", 200)).toEqual({ kind: "complete", refId: "R1" });
  });
  it("COMPLETE with another total is not paid", async () => {
    stub(json({ status: "COMPLETE", total_amount: "20.0", ref_id: "R1" }));
    expect(await checkStatus(cfg(), "u", 200)).toEqual({ kind: "not-paid" });
  });
  it("NOT_FOUND is not paid; PENDING is pending; service errors are unavailable", async () => {
    stub(json({ status: "NOT_FOUND" }));
    expect(await checkStatus(cfg(), "u", 200)).toEqual({ kind: "not-paid" });
    stub(json({ status: "PENDING" }));
    expect(await checkStatus(cfg(), "u", 200)).toEqual({ kind: "pending" });
    stub(json({ code: 0, error_message: "down" }));
    expect(await checkStatus(cfg(), "u", 200)).toEqual({ kind: "unavailable" });
  });
  it("a timeout or network error is unavailable (unknown), never not-paid", async () => {
    stub(() => Promise.reject(new DOMException("timed out", "TimeoutError")));
    expect(await checkStatus(cfg(), "u", 200)).toEqual({ kind: "unavailable" });
  });
  it("asks eSewa with our own values", async () => {
    const f = vi.fn((..._a: unknown[]) => json({ status: "NOT_FOUND" })());
    vi.stubGlobal("fetch", f);
    await checkStatus(cfg(), "MFF-1-x", 200);
    const url = new URL(String(f.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe("https://rc.esewa.com.np/api/epay/transaction/status/");
    expect(Object.fromEntries(url.searchParams)).toEqual({ product_code: "EPAYTEST", total_amount: "200", transaction_uuid: "MFF-1-x" });
  });
});
