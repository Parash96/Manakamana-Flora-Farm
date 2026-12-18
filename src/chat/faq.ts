import type { FaqEntry, Settings } from "@/data/types";
import { t, type Lang } from "@/i18n/t";

/**
 * Built-in answers, used when the owner hasn't written an FAQ in admin. Only generic, safe
 * statements: no invented nursery facts. `{hours}` is filled from settings by `renderFaq`.
 */
export const DEFAULT_FAQ: FaqEntry[] = [
  {
    id: "delivery",
    q: { en: "Do you deliver?", ne: "के तपाईंहरू डेलिभरी गर्नुहुन्छ?" },
    a: {
      en: "Yes, we deliver across Pokhara and nearby areas. Delivery charges apply according to distance — we'll confirm.",
      ne: "हो, हामी पोखरा र वरपरका क्षेत्रभर डेलिभरी गर्छौं। दूरीअनुसार डेलिभरी शुल्क लाग्छ — हामी पुष्टि गर्नेछौं।",
    },
  },
  {
    id: "hours",
    q: { en: "When are you open?", ne: "तपाईंहरू कहिले खुल्नुहुन्छ?" },
    a: { en: "{hours}", ne: "{hours}" },
  },
  {
    id: "location",
    q: { en: "Where is the nursery?", ne: "नर्सरी कहाँ छ?" },
    a: {
      en: "Our nursery is in Chauthe, Pokhara. You're welcome to visit.",
      ne: "हाम्रो नर्सरी चौथे, पोखरामा छ। तपाईंलाई भेट्न स्वागत छ।",
    },
  },
  {
    id: "payment",
    q: { en: "How can I pay?", ne: "म कसरी भुक्तानी गर्न सक्छु?" },
    a: {
      en: "You can pay by Cash on Delivery, eSewa, Khalti or Bank Transfer — we'll arrange it with you when we confirm your order.",
      ne: "तपाईं डेलिभरीमा नगद, eSewa, खल्ती (Khalti) वा बैंक ट्रान्सफरबाट तिर्न सक्नुहुन्छ — अर्डर पुष्टि गर्दा हामी मिलाउँछौं।",
    },
  },
  {
    id: "care",
    q: { en: "How do I look after my plant?", ne: "बिरुवाको हेरचाह कसरी गर्ने?" },
    a: {
      en: "As a rule of thumb, give your plant bright light, water it when the top of the soil feels dry, and avoid waterlogged soil. Each plant page has its own care notes, and you can ask us about a particular plant.",
      ne: "सामान्य नियमअनुसार बिरुवालाई राम्रो उज्यालो दिनुहोस्, माथिको माटो सुके मात्र पानी हाल्नुहोस्, र माटोमा पानी जम्न नदिनुहोस्। प्रत्येक बिरुवाको पृष्ठमा हेरचाहको जानकारी छ, र कुनै बिरुवाबारे हामीलाई सोध्न पनि सक्नुहुन्छ।",
    },
  },
];

/** EN + NE + romanised Nepali words. Latin words under 5 letters must match a whole word. */
export const FAQ_KEYWORDS: Record<string, string[]> = {
  delivery: ["deliver", "delivery", "shipping", "ship", "courier", "dispatch", "pathau", "pathaunu", "dhuwani", "shulka", "charge", "डेलिभरी", "पठाउ", "ढुवानी", "शुल्क", "होम डेलिभरी"],
  hours: ["hours", "open", "opening", "timing", "timings", "closed", "close", "kahile", "khulcha", "khulne", "khulchha", "samay", "baje", "खुल्छ", "खुल्ने", "समय", "बन्द", "बजे", "कहिले"],
  location: ["where", "location", "address", "map", "visit", "direction", "directions", "nursery", "chauthe", "pokhara", "kaha", "kahan", "kata", "thegana", "ठेगाना", "कहाँ", "चौथे", "पोखरा", "नर्सरी", "भेट्न"],
  payment: ["pay", "payment", "esewa", "khalti", "cash", "bank", "cod", "paisa", "tirne", "bhuktani", "भुक्तानी", "पैसा", "तिर्न", "तिर्ने", "खल्ती", "नगद"],
  care: ["care", "water", "watering", "sunlight", "sun", "fertilizer", "fertiliser", "soil", "repot", "pani", "dhup", "mal", "hercah", "herchah", "हेरचाह", "पानी", "घाम", "मल", "माटो"],
};

/** Words that mean "price/stock" or are filler; stripped before looking for a plant name. */
export const PRICE_WORDS = [
  "price", "prices", "cost", "rate", "rates", "much", "how", "many", "stock", "available", "availability", "have", "do", "you", "is", "are", "the", "a", "of", "for", "in", "me", "tell", "about", "what", "whats", "kati", "dam", "daam", "mulya", "mol", "bhau", "cha", "chha", "ho", "ko", "ka", "ma", "plant", "plants", "please", "pls", "want", "need", "buy", "kina", "can", "my", "our", "to", "it", "we", "i",
  "कति", "मूल्य", "भाउ", "दाम", "हो", "छ", "छन्", "को", "के", "मा", "बिरुवा", "स्टक", "उपलब्ध", "र", "लिन", "चाहिन्छ",
];

const GREETINGS = /^(hi|hii|hello|hey|namaste|namaskar|नमस्ते|नमस्कार|हेलो)\b[\s!.,🙏]*$/i;
export const isGreeting = (s: string) => GREETINGS.test(s.trim());

const tokens = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

function hits(words: string[], text: string, toks: string[]): number {
  let n = 0;
  for (const w of words) {
    const lw = w.toLowerCase();
    if (/[a-z]/.test(lw) && !lw.includes(" ")) {
      if (lw.length < 5 ? toks.includes(lw) : toks.some((x) => x === lw || x.startsWith(lw))) n++;
    } else if (text.includes(lw)) n++;
  }
  return n;
}

const STOP = new Set(PRICE_WORDS.map((w) => w.toLowerCase()));
const GENERIC = new Set(["what", "when", "does", "your", "have", "from", "with", "that", "this", "which", "where", "will", "can", "how", "the", "and", "you", "are", "for"]);

/** Best FAQ entry for a free-text question (known ids by keyword, any entry by question-word overlap). */
export function matchFaq(text: string, faq: FaqEntry[], lang: Lang): FaqEntry | null {
  const lower = text.toLowerCase();
  const toks = tokens(text);
  if (toks.length === 0) return null;
  let best: FaqEntry | null = null;
  let bestScore = 0;
  for (const e of faq) {
    let score = 0;
    const kw = FAQ_KEYWORDS[e.id];
    if (kw) score += hits(kw, lower, toks) * 3;
    const qToks = tokens(e.q[lang] || e.q.en).filter((w) => w.length >= 4 && !GENERIC.has(w) && !STOP.has(w));
    for (const w of qToks) if (toks.includes(w)) score += 1;
    if (score > bestScore) {
      best = e;
      bestScore = score;
    }
  }
  return best;
}

const TOPIC_QUERY = { delivery: "delivery deliver", hours: "hours open timing", location: "location address where" } as const;

/** The entry for a built-in topic: the owner's matching FAQ if there is one, else the default. */
export function faqForTopic(topic: keyof typeof TOPIC_QUERY, faq: FaqEntry[], lang: Lang): FaqEntry {
  return matchFaq(TOPIC_QUERY[topic], faq, lang) ?? DEFAULT_FAQ.find((e) => e.id === topic)!;
}

/** Text of a FAQ answer: `{hours}` comes from settings; blank hours say we'll confirm. */
export function renderFaq(entry: FaqEntry, lang: Lang, settings: Pick<Settings, "hours">): string {
  const a = (entry.a[lang] || entry.a.en).trim();
  if (!a.includes("{hours}")) return a;
  const h = (settings.hours[lang] || settings.hours.en).trim();
  return h ? a.replace("{hours}", t("chat.hoursAnswer", lang, { hours: h })) : t("chat.hoursUnknown", lang);
}

/** Words of a message that could name a plant (price words and FAQ keywords removed). */
export function plantCandidate(text: string): string {
  const faqWords = new Set(Object.values(FAQ_KEYWORDS).flat().filter((w) => !w.includes(" ")).map((w) => w.toLowerCase()));
  return text
    .replace(/[?!.,]/g, " ")
    .split(/\s+/)
    .filter((w) => w && (w.length > 2 || /[\u0900-\u097F]/.test(w)) && !STOP.has(w.toLowerCase()) && !faqWords.has(w.toLowerCase()))
    .join(" ");
}
