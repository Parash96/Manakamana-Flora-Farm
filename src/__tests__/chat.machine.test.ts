import { describe, expect, it } from "vitest";
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { PLANT_OPTIONS } from "@/data/types";
import { buildSearchIndex } from "@/search/index";
import { toCatalog } from "@/shop/catalog";
import { LEAD_BYTE_BUDGET, chatReducer, initialChatState, quickReplies, restoreChat, serializeChat, type ChatCtx, type ChatEvent, type ChatState } from "@/chat/machine";
import { DEFAULT_FAQ } from "@/chat/faq";

const monstera = makeProduct({
  id: "p-monstera",
  slug: "monstera-deliciosa",
  name: "Monstera Deliciosa",
  localName: "मोन्स्टेरा",
  scientificName: "Monstera deliciosa",
  category: "indoor",
  options: PLANT_OPTIONS.map((o, i) => ({ key: o.key, label: o.label, price: 1000 + i * 250, inStock: o.key !== "pot-big" })),
});
const rose = makeProduct({ id: "p-rose", slug: "rose", name: "Rose", localName: "गुलाफ" });
const products = [monstera, rose];

function ctx(over: Partial<ChatCtx> = {}, lang: "en" | "ne" = "en"): ChatCtx {
  return {
    lang,
    settings: { ...defaultSettings(), whatsapp: "9801234567", phone: "01-5555555", email: "hi@example.com" },
    catalog: toCatalog(products),
    index: buildSearchIndex(products),
    ...over,
  };
}

function run(events: ChatEvent[], c: ChatCtx = ctx(), from: ChatState = initialChatState): ChatState {
  return events.reduce((s, e) => chatReducer(s, e, c), from);
}
const open: ChatEvent[] = [{ type: "open", now: 1000 }, { type: "greeted" }];
const lastBot = (s: ChatState) => [...s.messages].reverse().find((m) => m.role === "bot")!;

describe("chat machine", () => {
  it("starts in greet with no messages, then shows the exact greeting and five chips", () => {
    const s0 = run([{ type: "open", now: 1000 }]);
    expect(s0.step).toBe("greet");
    expect(s0.messages).toHaveLength(0);
    const s = run(open);
    expect(s.step).toBe("topic");
    expect(s.messages[0].text).toBe("Namaste 🙏 Welcome to Plant House Manakamana Nursery! 🌿 How can we help you today?");
    expect(quickReplies(s, "en").map((q) => q.label)).toEqual([
      "🌱 Ask about a plant",
      "💰 Price & availability",
      "🚚 Delivery information",
      "📍 Nursery location & hours",
      "💬 Talk to us on WhatsApp",
    ]);
  });

  it("answers delivery from the default FAQ with the distance wording", () => {
    const s = run([...open, { type: "quick", id: "delivery" }]);
    expect(lastBot(s).text).toContain("Delivery charges apply according to distance — we'll confirm.");
    expect(lastBot(s).text).toContain("Pokhara and nearby areas");
  });

  it("answers delivery in Nepali too", () => {
    const s = run([...open, { type: "quick", id: "delivery" }], ctx({}, "ne"));
    expect(lastBot(s).text).toContain("दूरीअनुसार डेलिभरी शुल्क लाग्छ — हामी पुष्टि गर्नेछौं।");
  });

  it("uses the owner's FAQ when set, and DEFAULT_FAQ otherwise", () => {
    expect(DEFAULT_FAQ.map((e) => e.id)).toEqual(["delivery", "hours", "location", "payment", "care"]);
    const faq = [{ id: "x", q: { en: "Do you deliver to Patan?", ne: "" }, a: { en: "Yes, Patan is fine.", ne: "" } }];
    const c = ctx();
    c.settings = { ...c.settings, faq };
    expect(lastBot(run([...open, { type: "text", text: "do you deliver to patan" }], c)).text).toBe("Yes, Patan is fine.");
  });

  it("matches free-text questions by keyword (English and romanised Nepali)", () => {
    expect(lastBot(run([...open, { type: "text", text: "how can I pay?" }])).text).toContain("eSewa");
    expect(lastBot(run([...open, { type: "text", text: "delivery kati lagcha" }])).text).toContain("according to distance");
    expect(lastBot(run([...open, { type: "text", text: "kahile khulcha?" }])).text).toMatch(/hours|confirm/i);
    expect(lastBot(run([...open, { type: "text", text: "payment kasari garne, esewa?" }])).text).not.toMatch(/khalti/i);
  });

  it("says hours are confirmed on WhatsApp/phone when blank, and shows them when set", () => {
    const blank = ctx();
    blank.settings = { ...blank.settings, hours: { en: "", ne: "" } };
    expect(lastBot(run([...open, { type: "quick", id: "location" }], blank)).text).toContain("We'll confirm our opening hours on WhatsApp or by phone");
    const set = ctx();
    set.settings = { ...set.settings, hours: { en: "Sun–Fri 8am–5pm", ne: "" } };
    const s = run([...open, { type: "quick", id: "location" }], set);
    expect(lastBot(s).text).toContain("Chauthe, Pokhara");
    expect(lastBot(s).text).toContain("Sun–Fri 8am–5pm");
    expect(lastBot(s).links?.[0].href).toContain("google.com/maps");
  });

  it("price flow lists the four option prices with stock and links to the plant", () => {
    const s = run([...open, { type: "quick", id: "price" }, { type: "text", text: "monstera" }]);
    expect(s.step).toBe("plantAnswer");
    const m = lastBot(s);
    expect(m.text).toContain("Small pot: Rs. 1,000 — in stock");
    expect(m.text).toContain("Big pot: Rs. 1,250 — out of stock");
    expect(m.text).toContain("Small grow bag: Rs. 1,500 — in stock");
    expect(m.text).toContain("Big grow bag (7 inch): Rs. 1,750 — in stock");
    expect(m.links?.[0].href).toBe("/plants/monstera-deliciosa");
    expect(s.productId).toBe("p-monstera");
  });

  it("finds a plant in a sentence (price words removed) and in Nepali", () => {
    expect(lastBot(run([...open, { type: "text", text: "monstera price?" }])).text).toContain("Monstera Deliciosa");
    const ne = lastBot(run([...open, { type: "text", text: "मोन्स्टेरा कति हो?" }], ctx({}, "ne")));
    expect(ne.text).toContain("रु. १,०००");
    expect(ne.links?.[0].href).toBe("/ne/plants/monstera-deliciosa");
  });

  it("opening from a product prefills the plant and jumps to its price answer", () => {
    const s = run([{ type: "open", now: 1, productId: "p-monstera", topic: "Monstera Deliciosa" }, { type: "greeted" }]);
    expect(s.messages[0].role).toBe("bot");
    expect(s.messages[0].text).toContain("Namaste");
    expect(lastBot(s).text).toContain("Monstera Deliciosa — prices & availability");
    expect(s.step).toBe("plantAnswer");
    // already-greeted chat: jumps straight there
    const later = chatReducer(run(open), { type: "open", now: 2, productId: "p-rose", topic: "Rose" }, ctx());
    expect(lastBot(later).text).toContain("Rose — prices & availability");
  });

  it("unknown questions offer the team: asks for a name", () => {
    const s = run([...open, { type: "text", text: "can you landscape my garden" }]);
    expect(s.step).toBe("askName");
    expect(lastBot(s).text).toContain("connect you with our team");
  });

  it("asks name then phone; invalid phone re-asks with a hint; valid phone builds the lead (D12)", () => {
    let s = run([...open, { type: "quick", id: "whatsapp" }]);
    expect(s.step).toBe("askName");
    s = run([{ type: "text", text: "A" }], ctx(), s);
    expect(s.step).toBe("askName");
    s = run([{ type: "text", text: "Sita Rai" }], ctx(), s);
    expect(s.step).toBe("askPhone");
    expect(s.lead).toBeNull();
    s = run([{ type: "text", text: "12345" }], ctx(), s);
    expect(s.step).toBe("askPhone");
    expect(s.lead).toBeNull();
    expect(lastBot(s).text).toContain("valid phone number");
    s = run([{ type: "text", text: "98012 34567" }], ctx(), s);
    expect(s.step).toBe("sending");
    expect(s.lead).toMatchObject({ name: "Sita Rai", phone: "+9779801234567", lang: "en", topic: "Talk to us on WhatsApp" });
    expect(s.lead!.transcript.length).toBeGreaterThan(3);
  });

  it("hand-off: server waUrl + call + email on success; each hidden when blank", () => {
    const sending = run([...open, { type: "quick", id: "whatsapp" }, { type: "text", text: "Sita" }, { type: "text", text: "9801234567" }]);
    const ok = run([{ type: "leadResult", ok: true, waUrl: "https://wa.me/977980?text=hi" }], ctx(), sending);
    expect(lastBot(ok).text).toContain("Thanks Sita, we've passed this to our team");
    expect(lastBot(ok).links?.map((l) => [l.kind, l.href])).toEqual([
      ["whatsapp", "https://wa.me/977980?text=hi"],
      ["call", "tel:015555555"],
      ["email", "mailto:hi@example.com"],
    ]);
    const blank = ctx();
    blank.settings = { ...blank.settings, phone: "", email: "" };
    const noWa = run([{ type: "leadResult", ok: true, waUrl: null }], blank, sending);
    expect(lastBot(noWa).links).toBeUndefined();
  });

  it("failure says so and still offers links (WhatsApp built client-side)", () => {
    const sending = run([...open, { type: "quick", id: "whatsapp" }, { type: "text", text: "Sita" }, { type: "text", text: "9801234567" }]);
    const failed = run([{ type: "leadResult", ok: false }], ctx(), sending);
    expect(lastBot(failed).text).toContain("couldn't send");
    const wa = lastBot(failed).links!.find((l) => l.kind === "whatsapp")!;
    expect(wa.href).toMatch(/^https:\/\/wa\.me\/9779801234567\?text=/);
    expect(decodeURIComponent(wa.href)).toContain("I'm Sita");
    const bare = ctx();
    bare.settings = { ...bare.settings, whatsapp: "", phone: "", email: "" };
    expect(lastBot(run([{ type: "leadResult", ok: false }], bare, sending)).text).toContain("try again");
  });

  it("persists as versioned JSON; corrupt or wrong version gives a fresh chat", () => {
    const s = run([...open, { type: "quick", id: "delivery" }]);
    const back = restoreChat(serializeChat({ open: true, state: s }));
    expect(back.open).toBe(true);
    expect(back.state.messages).toEqual(s.messages);
    for (const bad of [null, "{nope", JSON.stringify({ v: 2, state: s }), JSON.stringify({ v: 1, state: { v: 1, step: "zzz", messages: [], seq: 0 } })]) {
      expect(restoreChat(bad)).toEqual({ open: false, state: initialChatState });
    }
  });

  it("keeps the lead body under the byte budget by dropping the oldest transcript lines", () => {
    const long = "नमस्ते बिरुवा बारे जान्न चाहन्छु ".repeat(60); // ~1.9k chars of Devanagari per line
    let s = run([...open, { type: "quick", id: "whatsapp" }]);
    for (let i = 0; i < 60; i++) s = run([{ type: "text", text: long.slice(0, 400) }], ctx(), { ...s, step: "topic" });
    s = run([{ type: "quick", id: "whatsapp" }, { type: "text", text: "Sita" }, { type: "text", text: "9801234567" }], ctx(), s);
    const lead = s.lead!;
    expect(new TextEncoder().encode(JSON.stringify(lead)).length).toBeLessThanOrEqual(LEAD_BYTE_BUDGET);
    expect(lead.transcript.length).toBeLessThan(s.messages.length);
    expect(lead.transcript.at(-1)!.text).toBe(s.messages.at(-1)!.text); // newest kept
  });

  it("uses the server waUrl only when it is a wa.me link", () => {
    const sending = run([...open, { type: "quick", id: "whatsapp" }, { type: "text", text: "Sita" }, { type: "text", text: "9801234567" }]);
    const bad = run([{ type: "leadResult", ok: true, waUrl: "https://evil.example/x" }], ctx(), sending);
    expect(lastBot(bad).links!.find((l) => l.kind === "whatsapp")!.href).toMatch(/^https:\/\/wa\.me\/9779801234567\?text=/);
  });
});
