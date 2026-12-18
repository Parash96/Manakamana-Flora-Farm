import "server-only";

/**
 * Khalti ePayment (KPG-2, https://docs.khalti.com/khalti-epayment/). Server-only: the secret key never
 * reaches the browser and is never logged. Mirrors the eSewa design: Khalti's lookup API is the only
 * thing that marks an order paid; the return URL's query string is never trusted.
 */

export type KhaltiEnv = "test" | "live";

const BASE_URLS = { test: "https://dev.khalti.com/api/v2", live: "https://khalti.com/api/v2" } as const;

/** Khalti rejects anything under Rs 10 ("Amount should be greater than Rs. 10, that is 1000 paisa"). */
export const KHALTI_MIN_PAISA = 1000;

export interface KhaltiConfig {
  env: KhaltiEnv;
  secretKey: string;
  baseUrl: string;
}

/**
 * null = Khalti cannot be used, callers must fail closed (and keep the old arranged-over-WhatsApp behaviour).
 * There is no public sandbox key: test mode needs the merchant's own key from test-admin.khalti.com.
 * In production KHALTI_ENV must be set explicitly and SITE_URL must be a real URL, because Khalti's
 * return_url / website_url are built from it (never from the request origin).
 */
export function getKhaltiConfig(): KhaltiConfig | null {
  const raw = process.env.KHALTI_ENV?.trim().toLowerCase();
  const prod = process.env.NODE_ENV === "production";
  if (prod && raw !== "live" && raw !== "test") return null;
  if (prod && !/^https?:\/\//.test(process.env.SITE_URL?.trim() ?? "")) return null;
  const secretKey = process.env.KHALTI_SECRET_KEY?.trim();
  if (!secretKey) return null;
  const env: KhaltiEnv = raw === "live" ? "live" : "test";
  return { env, secretKey, baseUrl: BASE_URLS[env] };
}

/** Plants subtotal in rupees -> paisa. */
export const toPaisa = (rupees: number): number => Math.round(rupees * 100);

export type InitiateResult =
  | { kind: "ok"; pidx: string; paymentUrl: string }
  | { kind: "too-small" } // under Khalti's minimum
  | { kind: "config" } // 401: the key is wrong. Logged server-side (never the key); callers fail closed
  | { kind: "unavailable" }; // anything else: Khalti down, 4xx we cannot fix, unexpected body

const post = (cfg: KhaltiConfig, path: string, body: unknown) =>
  fetch(`${cfg.baseUrl}${path}`, {
    method: "POST",
    headers: { Authorization: `Key ${cfg.secretKey}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });

const asObject = async (res: Response): Promise<Record<string, unknown>> => {
  try {
    const j: unknown = await res.json();
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

function logConfigProblem(where: string, res: Response): void {
  // Status only: the response and the key are deliberately left out of the log.
  console.error(`khalti ${where}: HTTP ${res.status}, check KHALTI_SECRET_KEY / KHALTI_ENV`);
}

/** Server-side POST /epayment/initiate/. Amount is in paisa. */
export async function initiatePayment(
  cfg: KhaltiConfig,
  opts: {
    purchaseOrderId: string;
    purchaseOrderName: string;
    amountPaisa: number;
    returnUrl: string;
    websiteUrl: string;
    customer?: { name: string; email?: string; phone: string };
  },
): Promise<InitiateResult> {
  if (opts.amountPaisa < KHALTI_MIN_PAISA) return { kind: "too-small" };
  try {
    const res = await post(cfg, "/epayment/initiate/", {
      return_url: opts.returnUrl,
      website_url: opts.websiteUrl,
      amount: opts.amountPaisa,
      purchase_order_id: opts.purchaseOrderId,
      purchase_order_name: opts.purchaseOrderName,
      ...(opts.customer
        ? { customer_info: { name: opts.customer.name, phone: opts.customer.phone, ...(opts.customer.email ? { email: opts.customer.email } : {}) } }
        : {}),
    });
    if (res.status === 401) {
      logConfigProblem("initiate", res);
      return { kind: "config" };
    }
    const j = await asObject(res);
    if (res.ok && typeof j.pidx === "string" && j.pidx && typeof j.payment_url === "string") {
      return { kind: "ok", pidx: j.pidx, paymentUrl: j.payment_url };
    }
    if (res.status === 400 && j.error_key === "validation_error" && "amount" in j) return { kind: "too-small" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export type LookupResult =
  | { kind: "complete"; transactionId: string }
  | { kind: "pending" } // Pending / Initiated / any status the docs do not define: hold, never fulfil
  | { kind: "refunded" } // Refunded / Partially Refunded
  | { kind: "not-paid" } // Expired, User canceled, unknown pidx, amount mismatch
  | { kind: "config" } // 401
  | { kind: "unavailable" }; // unreachable / timed out / 5xx: unknown, never treated as failed

/** POST /epayment/lookup/ with OUR stored pidx and the amount we expect (paisa). The only thing that marks an order paid. */
export async function lookupPayment(cfg: KhaltiConfig, pidx: string, expectedPaisa: number): Promise<LookupResult> {
  try {
    const res = await post(cfg, "/epayment/lookup/", { pidx });
    if (res.status === 401) {
      logConfigProblem("lookup", res);
      return { kind: "config" };
    }
    if (res.status >= 500) return { kind: "unavailable" };
    const j = await asObject(res); // Expired / User canceled come back as HTTP 400 with a JSON body, so read it whatever the code
    const status = typeof j.status === "string" ? j.status : "";
    switch (status) {
      case "Completed": {
        const total = typeof j.total_amount === "number" ? j.total_amount : Number(j.total_amount);
        if (!res.ok || total !== expectedPaisa || j.refunded === true) return { kind: "not-paid" };
        const txn = j.transaction_id;
        if (typeof txn !== "string" || !txn) return { kind: "pending" }; // "Completed" without a transaction id: do not fulfil on it
        return { kind: "complete", transactionId: txn };
      }
      case "Pending":
      case "Initiated":
        return { kind: "pending" };
      case "Refunded":
      case "Partially Refunded":
        return { kind: "refunded" };
      case "Expired":
      case "User canceled":
      case "Failed":
        return { kind: "not-paid" };
      case "":
        // {"detail":"Not found."} for a pidx Khalti does not know; any other bodyless answer is unknown.
        return res.status === 404 || j.detail === "Not found." ? { kind: "not-paid" } : { kind: "unavailable" };
      default:
        return { kind: "pending" }; // docs: hold anything else and ask Khalti
    }
  } catch {
    return { kind: "unavailable" };
  }
}
