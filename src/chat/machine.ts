import type { FaqEntry, Settings } from "@/data/types";
import { MAP_QUERY_FALLBACK } from "@/config/site";
import { formatNpr } from "@/lib/money";
import { normalizeNepalPhone, toWhatsAppNumber } from "@/lib/phone";
import { leadMessage, waUrl } from "@/lib/whatsapp";
import { localePath } from "@/i18n/paths";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { suggest, type SearchIndex } from "@/search/index";
import type { CatalogEntry } from "@/shop/catalog";
import { DEFAULT_FAQ, faqForTopic, isGreeting, matchFaq, plantCandidate, renderFaq } from "./faq";

/**
 * The chat conversation as a pure reducer: no React, no timers, no network. The widget feeds it
 * events and performs the one side effect, POSTing `state.lead` while `step === "sending"`.
 * Steps: greet → topic → (answer | plantQuery → plantAnswer) → askName → askPhone → sending → handoff.
 */
export type Step = "greet" | "topic" | "answer" | "plantQuery" | "plantAnswer" | "askName" | "askPhone" | "sending" | "handoff";

export interface ChatLink {
  kind: "page" | "map" | "whatsapp" | "call" | "email";
  label: string;
  href: string;
}
export interface ChatMessage {
  id: number;
  role: "user" | "bot";
  text: string;
  links?: ChatLink[];
}
export interface LeadDraft {
  name: string;
  phone: string;
  productId?: string;
  topic: string;
  question: string;
  transcript: { role: "user" | "bot"; text: string }[];
  lang: Lang;
}
export interface ChatState {
  v: 1;
  step: Step;
  messages: ChatMessage[];
  seq: number;
  name: string;
  /** Normalised phone; set only once valid. */
  phone: string;
  productId: string | null;
  /** Plant name or topic label of the current conversation. */
  topic: string;
  /** Last free-text question the visitor typed. */
  question: string;
  choices: { productId: string; label: string }[];
  pendingPlant: { productId?: string; topic?: string } | null;
  /** Set when a valid phone arrives (D12); the widget POSTs it and answers with `leadResult`. */
  lead: LeadDraft | null;
  /** POSTs started for the current lead; persisted so a reload mid-request resends at most once. */
  leadAttempts: number;
  sent: boolean;
  /** WhatsApp link the server returned for the saved lead (null when none). */
  waUrl: string | null;
  openedAt: number;
}

export interface ChatCtx {
  lang: Lang;
  settings: Pick<Settings, "whatsapp" | "phone" | "email" | "hours" | "address" | "mapQuery" | "faq">;
  catalog: CatalogEntry[];
  index: SearchIndex;
}

export type ChatEvent =
  | { type: "open"; now: number; productId?: string; topic?: string }
  | { type: "greeted" }
  | { type: "quick"; id: string }
  | { type: "text"; text: string }
  | { type: "leadAttempt" }
  | { type: "leadResult"; ok: boolean; waUrl?: string | null };

export const initialChatState: ChatState = {
  v: 1,
  step: "greet",
  messages: [],
  seq: 0,
  name: "",
  phone: "",
  productId: null,
  topic: "",
  question: "",
  choices: [],
  pendingPlant: null,
  lead: null,
  leadAttempts: 0,
  sent: false,
  waUrl: null,
  openedAt: 0,
};

export const QUICK_IDS = ["plant", "price", "delivery", "location", "whatsapp"] as const;
const QUICK_LABEL: Record<(typeof QUICK_IDS)[number], DictKey> = {
  plant: "chat.q.plant",
  price: "chat.q.price",
  delivery: "chat.q.delivery",
  location: "chat.q.location",
  whatsapp: "chat.q.whatsapp",
};

export interface QuickReply {
  id: string;
  label: string;
}

/** Chips to show under the last message. */
export function quickReplies(state: ChatState, lang: Lang): QuickReply[] {
  const back = { id: "back", label: t("chat.q.back", lang) };
  switch (state.step) {
    case "greet":
    case "sending":
      return [];
    case "askName":
    case "askPhone":
    case "plantQuery":
      return [...state.choices.map((c) => ({ id: `pick:${c.productId}`, label: c.label })), back];
    default:
      return QUICK_IDS.map((id) => ({ id, label: t(QUICK_LABEL[id], lang) }));
  }
}

// ---------- helpers ----------

function push(s: ChatState, ...msgs: Omit<ChatMessage, "id">[]): ChatState {
  let seq = s.seq;
  const added = msgs.map((m) => ({ ...m, id: ++seq }));
  return { ...s, seq, messages: [...s.messages, ...added] };
}

const bot = (text: string, links?: ChatLink[]): Omit<ChatMessage, "id"> => ({ role: "bot", text, ...(links?.length ? { links } : {}) });
const user = (text: string): Omit<ChatMessage, "id"> => ({ role: "user", text });

const faqList = (c: ChatCtx): FaqEntry[] => (c.settings.faq.length ? c.settings.faq : DEFAULT_FAQ);

const mapsLink = (c: ChatCtx): ChatLink => ({
  kind: "map",
  label: t("chat.maps", c.lang),
  href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.settings.mapQuery.trim() || MAP_QUERY_FALLBACK)}`,
});

function plantMessage(p: CatalogEntry, c: ChatCtx): Omit<ChatMessage, "id"> {
  const { lang } = c;
  const name = lang === "ne" && p.localName ? p.localName : p.name;
  const lines = p.options.map(
    (o) => `• ${o.label[lang] || o.label.en}: ${formatNpr(o.price, lang)} — ${t(o.inStock && p.inStock ? "chat.inStock" : "chat.outStock", lang)}`,
  );
  const head = t("chat.plantHead", lang, { name });
  const text = [head, ...lines, ...(p.inStock ? [] : [t("chat.plantOos", lang)])].join("\n");
  return bot(text, [{ kind: "page", label: t("chat.viewPlant", lang, { name }), href: localePath(lang, `/plants/${p.slug}`) }]);
}

function showPlant(s: ChatState, p: CatalogEntry, c: ChatCtx, withUser?: string): ChatState {
  const base = withUser ? push(s, user(withUser)) : s;
  return push(
    { ...base, step: "plantAnswer", productId: p.id, topic: p.name, choices: [], pendingPlant: null },
    plantMessage(p, c),
  );
}

const nameOf = (p: CatalogEntry, lang: Lang) => (lang === "ne" && p.localName ? p.localName : p.name);

function handoffLinks(c: ChatCtx, s: ChatState, responseWa: string | null | undefined, ok: boolean): ChatLink[] {
  const links: ChatLink[] = [];
  let wa: string | null = null;
  const trusted = !!responseWa && responseWa.startsWith("https://wa.me/");
  if (ok && (trusted || !responseWa)) wa = responseWa || null;
  else {
    const raw = c.settings.whatsapp.trim();
    const number = raw ? (toWhatsAppNumber(raw) ?? raw.replace(/\D/g, "")) : "";
    if (number) {
      const product = s.productId ? c.catalog.find((p) => p.id === s.productId)?.name : undefined;
      wa = waUrl(number, leadMessage({ name: s.name, productName: product, question: s.question || s.topic }));
    }
  }
  if (wa) links.push({ kind: "whatsapp", label: t("chat.link.whatsapp", c.lang), href: wa });
  const phone = c.settings.phone.trim();
  if (phone) links.push({ kind: "call", label: t("chat.link.call", c.lang), href: `tel:${phone.replace(/[^\d+]/g, "")}` });
  const email = c.settings.email.trim();
  if (email) links.push({ kind: "email", label: t("chat.link.email", c.lang), href: `mailto:${email}` });
  return links;
}

function startLead(s: ChatState, c: ChatCtx, firstBot: string): ChatState {
  if (s.sent) {
    return push({ ...s, step: "handoff", choices: [] }, bot(t("chat.already", c.lang), handoffLinks(c, s, s.waUrl, true)));
  }
  return push({ ...s, step: "askName", choices: [] }, bot(firstBot));
}

function answerFaq(s: ChatState, entry: FaqEntry, c: ChatCtx): ChatState {
  const links = entry.id === "location" ? [mapsLink(c)] : [];
  return push({ ...s, step: "answer", choices: [] }, bot(renderFaq(entry, c.lang, c.settings), links));
}

function locationAnswer(s: ChatState, c: ChatCtx): ChatState {
  const loc = faqForTopic("location", faqList(c), c.lang);
  const hours = faqForTopic("hours", faqList(c), c.lang);
  const text = [renderFaq(loc, c.lang, c.settings), renderFaq(hours, c.lang, c.settings)].filter(Boolean).join("\n\n");
  return push({ ...s, step: "answer", choices: [] }, bot(text, [mapsLink(c)]));
}

function findPlants(text: string, c: ChatCtx): CatalogEntry[] {
  const cand = plantCandidate(text);
  if (!cand) return [];
  return suggest(c.index, cand, c.lang, 4)
    .map((e) => c.catalog.find((p) => p.slug === e.slug))
    .filter((p): p is CatalogEntry => !!p);
}

function offerPlants(s: ChatState, matches: CatalogEntry[], c: ChatCtx): ChatState {
  if (matches.length === 1) return showPlant(s, matches[0], c);
  return push(
    {
      ...s,
      step: "plantQuery",
      choices: matches.map((p) => ({ productId: p.id, label: nameOf(p, c.lang) })),
    },
    bot(t("chat.didYouMean", c.lang)),
  );
}

function unknown(s: ChatState, c: ChatCtx): ChatState {
  return startLead(s, c, t("chat.unknown", c.lang));
}

function route(s: ChatState, text: string, c: ChatCtx): ChatState {
  let st = push({ ...s, question: text, choices: [] }, user(text));
  if (isGreeting(text)) return push({ ...st, step: "topic" }, bot(t("chat.hello", c.lang)));
  const plants = findPlants(text, c);
  if (plants.length) return offerPlants(st, plants, c);
  const faq = matchFaq(text, faqList(c), c.lang);
  if (faq) return faq.id === "location" && !c.settings.faq.length ? locationAnswer(st, c) : answerFaq(st, faq, c);
  return unknown(st, c);
}

/** Max UTF-8 size of the lead JSON; the API rejects bodies over 64 KB, leaving headroom for hp/elapsedMs. */
export const LEAD_BYTE_BUDGET = 48 * 1024;

function buildLead(s: ChatState, c: ChatCtx, phone: string): LeadDraft {
  const topic = s.topic || s.question.slice(0, 120);
  const lead: LeadDraft = {
    name: s.name,
    phone,
    ...(s.productId ? { productId: s.productId } : {}),
    topic: topic.slice(0, 200),
    question: (s.question || s.topic).slice(0, 1000),
    transcript: s.messages.slice(-100).map((m) => ({ role: m.role, text: m.text.slice(0, 2000) })),
    lang: c.lang,
  };
  // Keep the whole body under the server's 64 KB cap (Devanagari is 3 bytes/char): drop the oldest lines first.
  const bytes = (l: LeadDraft) => new TextEncoder().encode(JSON.stringify(l)).length;
  while (lead.transcript.length > 0 && bytes(lead) > LEAD_BYTE_BUDGET) lead.transcript.shift();
  return lead;
}

function onQuick(s: ChatState, id: string, c: ChatCtx): ChatState {
  const { lang } = c;
  if (id === "back") return push({ ...s, step: "topic", choices: [] }, bot(t("chat.hello", lang)));
  if (id.startsWith("pick:")) {
    const p = c.catalog.find((x) => x.id === id.slice(5));
    return p ? showPlant(s, p, c, nameOf(p, lang)) : s;
  }
  const label = (QUICK_IDS as readonly string[]).includes(id) ? t(QUICK_LABEL[id as (typeof QUICK_IDS)[number]], lang) : id;
  const base = push({ ...s, choices: [] }, user(label));
  switch (id) {
    case "plant":
      return push({ ...base, step: "plantQuery", topic: t("chat.topic.plant", lang) }, bot(t("chat.askPlant", lang)));
    case "price":
      return push({ ...base, step: "plantQuery", topic: t("chat.topic.price", lang) }, bot(t("chat.askPrice", lang)));
    case "delivery":
      return answerFaq({ ...base, topic: t("chat.topic.delivery", lang) }, faqForTopic("delivery", faqList(c), lang), c);
    case "location":
      return locationAnswer({ ...base, topic: t("chat.topic.location", lang) }, c);
    case "whatsapp":
      return startLead({ ...base, topic: t("chat.topic.whatsapp", lang) }, c, t("chat.connect", lang));
    default:
      return s;
  }
}

function onPlantQuery(s: ChatState, text: string, c: ChatCtx): ChatState {
  const st = push({ ...s, question: text, choices: [] }, user(text));
  const plants = findPlants(text, c);
  if (plants.length) return offerPlants(st, plants, c);
  return push({ ...st, step: "plantQuery" }, bot(t("chat.noPlant", c.lang, { q: text })));
}

function onText(s: ChatState, raw: string, c: ChatCtx): ChatState {
  const text = raw.trim();
  if (!text) return s;
  switch (s.step) {
    case "greet":
    case "sending":
      return s;
    case "askName": {
      const st = push(s, user(text));
      if (text.length < 2 || text.length > 80) return push(st, bot(t("chat.nameInvalid", c.lang)));
      return push({ ...st, name: text, step: "askPhone" }, bot(t("chat.askPhone", c.lang, { name: text })));
    }
    case "askPhone": {
      const st = push(s, user(text));
      const phone = normalizeNepalPhone(text);
      if (!phone) return push(st, bot(t("chat.phoneInvalid", c.lang)));
      const next = { ...st, phone, step: "sending" as const, leadAttempts: 0 };
      return { ...next, lead: buildLead(next, c, phone) };
    }
    case "plantQuery":
      return onPlantQuery(s, text, c);
    default:
      return route(s, text, c);
  }
}

function openPlant(s: ChatState, d: { productId?: string; topic?: string }, c: ChatCtx): ChatState {
  const p = d.productId ? c.catalog.find((x) => x.id === d.productId) : undefined;
  if (p) return showPlant(s, p, c, t("chat.userPrice", c.lang, { name: nameOf(p, c.lang) }));
  return push({ ...s, step: "plantQuery" }, bot(t("chat.askPlant", c.lang)));
}

export function chatReducer(state: ChatState, event: ChatEvent, ctx: ChatCtx): ChatState {
  switch (event.type) {
    case "open": {
      if (state.step === "sending") return state;
      const has = !!(event.productId || event.topic);
      const s = state.openedAt ? state : { ...state, openedAt: event.now };
      if (!has) return s;
      if (s.messages.length === 0) return { ...s, pendingPlant: { productId: event.productId, topic: event.topic } };
      return openPlant(s, event, ctx);
    }
    case "greeted": {
      if (state.messages.length > 0) return state;
      const s = push({ ...state, step: "topic" }, bot(t("chat.greeting", ctx.lang)));
      return s.pendingPlant ? openPlant({ ...s, pendingPlant: null }, s.pendingPlant, ctx) : s;
    }
    case "quick":
      return state.step === "greet" || state.step === "sending" ? state : onQuick(state, event.id, ctx);
    case "text":
      return onText(state, event.text, ctx);
    case "leadAttempt":
      return state.step === "sending" ? { ...state, leadAttempts: state.leadAttempts + 1 } : state;
    case "leadResult": {
      if (state.step !== "sending") return state;
      const links = handoffLinks(ctx, state, event.waUrl, event.ok);
      const text = event.ok
        ? t("chat.thanks", ctx.lang, { name: state.name })
        : links.length
          ? t("chat.failed", ctx.lang)
          : t("chat.failedNone", ctx.lang);
      return push({ ...state, step: "handoff", sent: event.ok, waUrl: event.ok ? (event.waUrl ?? null) : null, lead: null }, bot(text, links));
    }
  }
}

// ---------- persistence ----------

export const CHAT_STORAGE_KEY = "mff-chat";

const STEPS: Step[] = ["greet", "topic", "answer", "plantQuery", "plantAnswer", "askName", "askPhone", "sending", "handoff"];

export interface ChatSnapshot {
  open: boolean;
  state: ChatState;
}

/** Parses the sessionStorage payload; anything unexpected gives a fresh, closed chat. */
export function restoreChat(raw: string | null): ChatSnapshot {
  const fresh: ChatSnapshot = { open: false, state: initialChatState };
  if (!raw) return fresh;
  try {
    const d = JSON.parse(raw) as { v?: number; open?: unknown; state?: Partial<ChatState> };
    const s = d?.state;
    if (d?.v !== 1 || !s || s.v !== 1 || !STEPS.includes(s.step as Step) || !Array.isArray(s.messages) || typeof s.seq !== "number") return fresh;
    const ok = s.messages.every((m) => m && typeof m.id === "number" && (m.role === "user" || m.role === "bot") && typeof m.text === "string");
    if (!ok) return fresh;
    return { open: d.open === true, state: { ...initialChatState, ...s } as ChatState };
  } catch {
    return fresh;
  }
}

export function serializeChat(snapshot: ChatSnapshot): string {
  return JSON.stringify({ v: 1, ...snapshot });
}
