import type { PaymentMethod } from "@/data/types";
import type { PaymentState } from "@/lib/paymentState";
import { nepalDateTime } from "./format";

const METHOD: Record<PaymentMethod, string> = {
  "Cash on Delivery": "Cash on delivery",
  eSewa: "eSewa",
  Khalti: "Khalti", // legacy orders only (Khalti was removed; old orders still display)
  "Bank Transfer": "Bank transfer",
};

/** Offline Khalti was arranged over WhatsApp; offline eSewa is a manual transfer. Say so instead of a bare name. */
function methodLabel(s: PaymentState): string {
  if (s.online) return METHOD[s.method];
  return s.method === "Khalti" ? "Khalti (arranged)" : s.method === "eSewa" ? "eSewa (manual)" : METHOD[s.method];
}

/** The words of the payment pill. Always spells out Paid / Pending, so colour is never the only signal. */
export function paymentLabel(s: PaymentState): string {
  const when = s.paidAt ? ` · ${nepalDateTime(s.paidAt)}` : "";
  switch (s.state) {
    case "paid":
      if (s.source === "owner") return `Paid · by owner · ${methodLabel(s)}${when}`;
      return `Paid · ${methodLabel(s)}${s.test ? " (TEST)" : ""}${when}${s.ref ? ` · ${s.method === "Khalti" ? "txn" : "ref"} ${s.ref}` : ""}`;
    case "pending":
      return `Pending · ${methodLabel(s)}`;
    case "awaiting":
      return `Awaiting payment · ${methodLabel(s)}`;
    case "failed":
      return `Payment failed · ${methodLabel(s)}`;
    case "cancelled":
      return "Cancelled · not paid";
  }
}
