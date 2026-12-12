import { describe, it, expect } from "vitest";
import { normalizeNepalPhone, toWhatsAppNumber } from "@/lib/phone";

describe("normalizeNepalPhone", () => {
  it.each(["9801069699", "+977 980-1069699", "00977 9801069699", "९८०१०६९६९९"])(
    "normalizes %s",
    (s) => expect(normalizeNepalPhone(s)).toBe("+9779801069699"),
  );
  it("rejects too-short input", () => expect(normalizeNepalPhone("123")).toBeNull());
  it("keeps landline digits", () =>
    expect(normalizeNepalPhone("01-4123456")).toBe("014123456"));
});

describe("toWhatsAppNumber", () => {
  it("converts mobile", () =>
    expect(toWhatsAppNumber("9801069699")).toBe("9779801069699"));
  it("rejects landline", () => expect(toWhatsAppNumber("01-4123456")).toBeNull());
});
