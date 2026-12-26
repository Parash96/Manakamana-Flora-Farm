import type { Category, Product } from "@/data/types";
import { t, type Lang } from "@/i18n/t";

/**
 * Instant header search. The index is a small serialisable array (only what a suggestion row
 * needs), sent with the page; all matching happens in the browser, so it works offline.
 */
export interface SearchEntry {
  slug: string;
  name: string;
  localName: string;
  scientificName: string;
  category: Category;
  image: string | null;
}
export type SearchIndex = SearchEntry[];

export function buildSearchIndex(products: Pick<Product, "slug" | "name" | "localName" | "scientificName" | "category" | "images">[]): SearchIndex {
  return products.map((p) => ({
    slug: p.slug,
    name: p.name,
    localName: p.localName,
    scientificName: p.scientificName,
    category: p.category,
    image: p.images[0]?.url || null,
  }));
}

// ---------- normalisation ----------

const DEVANAGARI = /[ऀ-ॿ]/;

/** Latin: lower case, no diacritics, and loose spelling (aa→a, ee→i, ph→f, doubled letters…). */
export function normLatin(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/chh/g, "ch")
    .replace(/ph/g, "f")
    .replace(/sh/g, "s")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function normDeva(s: string): string {
  return s.normalize("NFC").replace(/[^ऀ-ॿ0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

const CONS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ng", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "ny",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh",
  ष: "sh", स: "s", ह: "h",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ii", उ: "u", ऊ: "uu", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऍ: "e", ऑ: "o",
};
const MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॅ": "e", "ॉ": "o",
};
const HALANT = "्";
const NUKTA = "़";

/** Rough phonetic romanisation so "chameli" finds चमेली and "suntala" finds सुन्तला. */
export function romanize(s: string): string {
  const chars = [...s.normalize("NFC").replaceAll(NUKTA, "")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (CONS[c]) {
      out += CONS[c];
      const next = chars[i + 1];
      if (next && MATRAS[next]) {
        out += MATRAS[next];
        i++;
      } else if (next === HALANT) {
        i++;
      } else if (next && (CONS[next] || VOWELS[next] || next === "ं" || next === "ँ")) {
        out += "a"; // inherent vowel inside a word; dropped at the end of a word
      }
    } else if (VOWELS[c]) out += VOWELS[c];
    else if (c === "ं" || c === "ँ") out += "n";
    else if (c === "ः") out += "h";
    else if (c >= "०" && c <= "९") out += String(c.charCodeAt(0) - 0x0966);
    else if (/\s/.test(c)) out += " ";
  }
  return out;
}

// ---------- matching ----------

interface Prepared {
  entry: SearchEntry;
  latin: { tokens: string[]; weight: number }[];
  deva: { tokens: string[]; weight: number }[];
  nameNorm: string;
  localNorm: string;
}

const toks = (s: string) => s.split(" ").filter(Boolean);
const cache = new WeakMap<SearchIndex, Prepared[]>();

function prepare(index: SearchIndex): Prepared[] {
  let p = cache.get(index);
  if (p) return p;
  p = index.map((e) => {
    const catKey = `cat.${e.category}` as const;
    return {
      entry: e,
      nameNorm: normLatin(e.name),
      localNorm: normDeva(e.localName),
      latin: [
        { tokens: toks(normLatin(e.name)), weight: 10 },
        { tokens: toks(normLatin(romanize(e.localName))), weight: 8 },
        { tokens: toks(normLatin(e.scientificName)), weight: 6 },
        { tokens: toks(normLatin(t(catKey, "en"))), weight: 3 },
      ],
      deva: [
        { tokens: toks(normDeva(e.localName)), weight: 10 },
        { tokens: toks(normDeva(t(catKey, "ne"))), weight: 3 },
      ],
    };
  });
  cache.set(index, p);
  return p;
}

/** 3 exact token, 2 prefix, 1 substring (3+ chars), 0 none. */
function tokenScore(q: string, tokens: string[]): number {
  let best = 0;
  for (const tk of tokens) {
    if (tk === q) return 3;
    if (tk.startsWith(q)) best = Math.max(best, 2);
    else if (q.length >= 3 && tk.includes(q)) best = Math.max(best, 1);
  }
  return best;
}

/**
 * Suggestions for a query: every query word must match some field (name, local name — also
 * romanised —, scientific name or category label). Latin is case/diacritic-insensitive;
 * Devanagari is matched as typed. `lang` is accepted for API symmetry; both scripts work in both UIs.
 */
export function suggest(index: SearchIndex, query: string, lang: Lang, limit = 6): SearchEntry[] {
  void lang;
  const deva = DEVANAGARI.test(query);
  const q = deva ? normDeva(query) : normLatin(query);
  const qTokens = toks(q);
  if (qTokens.length === 0) return [];

  const scored: { e: SearchEntry; score: number }[] = [];
  for (const p of prepare(index)) {
    const fields = deva ? p.deva : p.latin;
    let score = 0;
    let all = true;
    for (const qt of qTokens) {
      let best = 0;
      for (const f of fields) best = Math.max(best, tokenScore(qt, f.tokens) * f.weight);
      if (best === 0) {
        all = false;
        break;
      }
      score += best;
    }
    if (!all) continue;
    if (!deva && p.nameNorm.startsWith(q)) score += 15;
    if (deva && p.localNorm.startsWith(q)) score += 15; // सयपत्री: Marigold before बोनान्जा सयपत्री
    scored.push({ e: p.entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
  return scored.slice(0, limit).map((s) => s.e);
}
