import "server-only";

/**
 * eSewa ePay v2 (https://developer.esewa.com.np). Server-only: the secret key never reaches the browser.
 * Web Crypto only, so it runs the same on Cloudflare Workers and Node.
 */

export type EsewaEnv = "test" | "live";

export const ESEWA_FORM_URLS = {
  test: "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
  live: "https://epay.esewa.com.np/api/epay/main/v2/form",
} as const;

const STATUS_URLS = {
  test: "https://rc.esewa.com.np/api/epay/transaction/status/",
  live: "https://epay.esewa.com.np/api/epay/transaction/status/",
} as const;

// eSewa's published UAT sandbox credentials. Public, so they are only ever used in test mode.
const TEST_PRODUCT_CODE = "EPAYTEST";
const TEST_SECRET_KEY = "8gBm/:&EnhH.1/q";

export interface EsewaConfig {
  env: EsewaEnv;
  productCode: string;
  secretKey: string;
  formUrl: string;
  statusUrl: string;
}

/** null = eSewa cannot be used (live mode without both keys): callers must fail closed. */
export function getEsewaConfig(): EsewaConfig | null {
  const raw = process.env.ESEWA_ENV?.trim().toLowerCase();
  // Production must opt in explicitly: an unset ESEWA_ENV must never send real customers to the public sandbox.
  if (process.env.NODE_ENV === "production" && raw !== "live" && raw !== "test") return null;
  const env: EsewaEnv = raw === "live" ? "live" : "test";
  const productCode = process.env.ESEWA_PRODUCT_CODE?.trim() || (env === "test" ? TEST_PRODUCT_CODE : "");
  const secretKey = process.env.ESEWA_SECRET_KEY?.trim() || (env === "test" ? TEST_SECRET_KEY : "");
  if (!productCode || !secretKey) return null;
  return { env, productCode, secretKey, formUrl: ESEWA_FORM_URLS[env], statusUrl: STATUS_URLS[env] };
}

const enc = new TextEncoder();

/** base64(HMAC-SHA256(message, key)) */
export async function esewaSign(message: string, secretKey: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secretKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  let bin = "";
  for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Constant-time string compare (length leak only). */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** "1,000.0" -> 1000. NaN when not a plain number. */
export function parseAmount(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return NaN;
  const s = v.replace(/,/g, "").trim();
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

const UUID_RE = /^(MFF-\d{8}-\d{4,})-(\d+)-[0-9a-f]+$/;

/** transaction_uuid -> order id. Order ids contain hyphens, hence the anchored pattern. */
export function orderIdFromUuid(uuid: string): string | null {
  return UUID_RE.exec(uuid)?.[1] ?? null;
}

/** `<orderId>-<attempt>-<6 random hex>`: unguessable, so a shared-sandbox transaction cannot be replayed onto our order. */
export function newTransactionUuid(orderId: string, attempt: number): string {
  const r = crypto.getRandomValues(new Uint8Array(3));
  return `${orderId}-${attempt}-${[...r].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export interface EsewaForm {
  action: string;
  fields: Record<string, string>;
}

/** Signed form fields. Amount = order total (plants + delivery); no tax/service charge. */
export async function buildEsewaForm(opts: {
  cfg: EsewaConfig;
  uuid: string;
  amount: number;
  successUrl: string;
  failureUrl: string;
}): Promise<EsewaForm> {
  const { cfg, uuid } = opts;
  const total = String(opts.amount);
  const message = `total_amount=${total},transaction_uuid=${uuid},product_code=${cfg.productCode}`;
  return {
    action: cfg.formUrl,
    fields: {
      amount: total,
      tax_amount: "0",
      total_amount: total,
      transaction_uuid: uuid,
      product_code: cfg.productCode,
      product_service_charge: "0",
      product_delivery_charge: "0",
      success_url: opts.successUrl,
      failure_url: opts.failureUrl,
      signed_field_names: "total_amount,transaction_uuid,product_code",
      signature: await esewaSign(message, cfg.secretKey),
    },
  };
}

export interface ReturnData {
  transaction_uuid: string;
  total_amount: string;
  product_code: string;
  status: string;
}

/**
 * Decodes and signature-checks the `data` query value eSewa appends to success_url.
 * null for anything malformed or unsigned. This only proves the data was signed with the
 * key; because the sandbox key is public it NEVER proves payment: use checkStatus for that.
 */
export async function verifyReturnData(raw: string | null, cfg: EsewaConfig): Promise<ReturnData | null> {
  if (!raw || raw.length > 4096) return null;
  let obj: Record<string, unknown>;
  try {
    // URLSearchParams turned "+" into " "; put it back. Accept url-safe base64 too.
    const b64 = raw.replace(/ /g, "+").replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    obj = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const names = typeof obj.signed_field_names === "string" ? obj.signed_field_names.split(",") : [];
  for (const need of ["transaction_uuid", "total_amount", "status", "product_code"]) if (!names.includes(need)) return null;
  const parts: string[] = [];
  for (const n of names) {
    const v = obj[n];
    if (typeof v !== "string" && typeof v !== "number") return null;
    parts.push(`${n}=${v}`);
  }
  if (typeof obj.signature !== "string") return null;
  const expected = await esewaSign(parts.join(","), cfg.secretKey);
  if (!safeEqual(expected, obj.signature)) return null;
  if (obj.product_code !== cfg.productCode) return null;
  return {
    transaction_uuid: String(obj.transaction_uuid),
    total_amount: String(obj.total_amount),
    product_code: String(obj.product_code),
    status: String(obj.status),
  };
}

export type StatusResult =
  | { kind: "complete"; refId: string }
  | { kind: "pending" } // eSewa itself says PENDING / AMBIGUOUS
  | { kind: "unavailable" } // eSewa unreachable / timed out / no answer: unknown, never treated as failed
  | { kind: "not-paid" }; // NOT_FOUND, CANCELED, refunds, amount mismatch

/** Asks eSewa directly, with OUR stored uuid / product code / amount. The only thing that marks an order paid. */
export async function checkStatus(cfg: EsewaConfig, uuid: string, amount: number): Promise<StatusResult> {
  const url = `${cfg.statusUrl}?${new URLSearchParams({
    product_code: cfg.productCode,
    total_amount: String(amount),
    transaction_uuid: uuid,
  })}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return { kind: "unavailable" };
    const j = (await res.json()) as Record<string, unknown>;
    const status = typeof j.status === "string" ? j.status : "";
    if (status === "COMPLETE") {
      const ok =
        parseAmount(j.total_amount) === amount &&
        (j.transaction_uuid === undefined || j.transaction_uuid === uuid) &&
        (j.product_code === undefined || j.product_code === cfg.productCode);
      if (!ok) return { kind: "not-paid" };
      return { kind: "complete", refId: j.ref_id != null ? String(j.ref_id) : "" };
    }
    if (status === "PENDING" || status === "AMBIGUOUS") return { kind: "pending" };
    if (status) return { kind: "not-paid" };
    return { kind: "unavailable" }; // {code:0, error_message}: service unavailable
  } catch {
    return { kind: "unavailable" };
  }
}
