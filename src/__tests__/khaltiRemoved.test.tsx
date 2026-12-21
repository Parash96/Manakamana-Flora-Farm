import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ManualPayCard } from "@/components/checkout/ManualPayCard";
import { OrderThanks } from "@/components/checkout/OrderThanks";
import { orderInputSchema, settingsSchema } from "@/data/schemas";
import { defaultSettings } from "@/data/helpers";
import { dict } from "@/i18n/dict";
import { manualPayFor } from "@/lib/paymentMode";
import { derivePayment } from "@/lib/paymentState";
import { paymentLabel } from "@/app/admin/_lib/paymentView";

// Khalti was removed. These cover what must keep working for data saved before that.
const legacyOrder = {
  name: "A", phone: "+9779812345678", address: "x", area: "Pokhara", deliveryDate: "2026-12-20", payment: "Khalti" as const,
  items: [{ productId: "p1", name: "Rose", optionKey: "k", optionLabel: "K", unitPrice: 200, qty: 1, lineTotal: 200 }], subtotal: 200, delivery: "by-distance" as const, status: "new" as const, telegramSent: false, lang: "en" as const,
  paymentStatus: "paid" as const, khalti: { env: "live" as const, pidxs: ["p"], attempts: 1, transactionId: "T1" },
};

describe("legacy Khalti data", () => {
  it("an old Khalti order still parses and displays as Khalti", () => {
    expect(orderInputSchema.safeParse(legacyOrder).success).toBe(true);
    expect(paymentLabel(derivePayment({ ...legacyOrder, manualPayment: undefined }))).toBe("Paid · Khalti · txn T1");
  });

  it("an old Khalti order has no manual details, so its order page shows the generic fallback text", () => {
    expect(manualPayFor("Khalti", undefined)).toBeNull();
    render(<OrderThanks lang="en" id="MFF-20261201-0001" payment={null} manual="fallback" order={{ payment: "Khalti", items: legacyOrder.items, subtotal: 200 }} />);
    expect(screen.queryByText(/khalti/i)).toBeNull();
    expect(screen.getByTestId("order-total")).toHaveTextContent("Rs. 200"); // no deliveryQuote: total = subtotal
  });

  it("an old settings row with payments.khalti parses and the block is dropped on save", () => {
    const old = { ...defaultSettings(), faq: [], testimonials: [], payments: { ...defaultSettings().payments, khalti: { show: true, id: "9811111111", name: "x", qrUrl: "" } } };
    const r = settingsSchema.safeParse(old);
    expect(r.success).toBe(true);
    expect(r.success && "khalti" in r.data.payments).toBe(false);
  });
});

describe("mobile banking wording", () => {
  it("the bank labels say mobile banking in English and Nepali", () => {
    expect(dict.en["pay.bank"]).toBe("Bank transfer / Mobile banking (scan QR)");
    expect(dict.en["pay.opt.bankManual"]).toBe("Bank transfer / Mobile banking (scan QR)");
    expect(dict.ne["pay.bank"]).toBe("बैंक ट्रान्सफर / मोबाइल बैंकिङ (QR स्क्यान)");
    expect(dict.ne["pay.opt.bankManual"]).toBe("बैंक ट्रान्सफर / मोबाइल बैंकिङ (QR स्क्यान)");
    expect(JSON.stringify(dict)).not.toMatch(/khalti|खल्ती/i);
  });

  const bank = (qrUrl?: string) => ({ method: "Bank Transfer" as const, rows: [{ key: "accountNumber" as const, value: "0123", copy: true }], ...(qrUrl ? { qrUrl } : {}) });
  it("the order page bank card shows the Fonepay / NepalPay hint above the QR, in both languages", () => {
    const en = render(<ManualPayCard lang="en" id="MFF-1" amount={100} pay={bank("/uploads/qr-bank-1-960.webp")} />);
    expect(screen.getByText("Scan with any mobile banking app (Fonepay / NepalPay)")).toBeInTheDocument();
    en.unmount();
    render(<ManualPayCard lang="ne" id="MFF-1" amount={100} pay={bank("/uploads/qr-bank-1-960.webp")} />);
    expect(screen.getByText(dict.ne["pay.manual.bankHint"])).toBeInTheDocument();
  });

  it("no QR means no hint", () => {
    render(<ManualPayCard lang="en" id="MFF-1" amount={100} pay={bank()} />);
    expect(screen.queryByText(/Fonepay/)).toBeNull();
  });
});
