"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CloseIcon, MinusIcon } from "@/components/icons";
import { t, type Lang } from "@/i18n/t";
import type { SearchIndex } from "@/search/index";
import type { CatalogEntry } from "@/shop/catalog";
import type { OpenChatDetail } from "./chatBus";
import { CHAT_STORAGE_KEY, chatReducer, initialChatState, quickReplies, restoreChat, serializeChat, type ChatCtx, type ChatEvent, type ChatLink, type ChatState } from "./machine";

const TYPING_MS = 900;
const LEAD_TIMEOUT_MS = 12_000;
/** Original send + one resend after a reload mid-request. */
const MAX_ATTEMPTS = 2;

interface Props {
  lang: Lang;
  settings: ChatCtx["settings"];
  catalog: CatalogEntry[];
  index: SearchIndex;
  open: boolean;
  request: { detail: OpenChatDetail; n: number } | null;
  onMinimise: () => void;
}

function readSnapshot() {
  try {
    return restoreChat(sessionStorage.getItem(CHAT_STORAGE_KEY));
  } catch {
    return restoreChat(null);
  }
}

const isMobile = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 767px)").matches;

export default function ChatPanel({ lang, settings, catalog, index, open, request, onMinimise }: Props) {
  const ctx = useMemo<ChatCtx>(() => ({ lang, settings, catalog, index }), [lang, settings, catalog, index]);
  const [state, setState] = useState<ChatState>(() => readSnapshot().state);
  const send = useCallback((e: ChatEvent) => setState((s) => chatReducer(s, e, ctx)), [ctx]);

  const dialog = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const handled = useRef<object | null | undefined>(undefined);
  const posted = useRef<object | null>(null);
  const [draft, setDraft] = useState("");

  // First mount and every "open chat" request (e.g. "Ask about this plant").
  useEffect(() => {
    if (handled.current === request) return;
    handled.current = request;
    send({ type: "open", now: Date.now(), ...(request?.detail ?? {}) });
  }, [request, send]);

  // Typing indicator, then the greeting.
  const greeting = state.step === "greet" && state.openedAt > 0 && state.messages.length === 0;
  useEffect(() => {
    if (!greeting) return;
    const id = setTimeout(() => send({ type: "greeted" }), TYPING_MS);
    return () => clearTimeout(id);
  }, [greeting, send]);

  // D12: the lead is only ever sent once the visitor has given a valid phone (state.lead exists).
  // A restored "sending" state resends at most once (leadAttempts is persisted); a hung request times out.
  useEffect(() => {
    const lead = state.lead;
    if (state.step !== "sending" || !lead || posted.current === lead) return;
    posted.current = lead;
    if (state.leadAttempts >= MAX_ATTEMPTS) {
      send({ type: "leadResult", ok: false });
      return;
    }
    send({ type: "leadAttempt" });
    const elapsedMs = Math.max(0, Date.now() - state.openedAt);
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctl.abort();
        reject(new Error("timeout"));
      }, LEAD_TIMEOUT_MS);
    });
    const post = (async () => {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...lead, hp: "", elapsedMs }),
        signal: ctl.signal,
      });
      if (res.status !== 201) return { ok: false as const };
      const body = (await res.json().catch(() => ({}))) as { waUrl?: string | null };
      return { ok: true as const, waUrl: body.waUrl ?? null };
    })();
    Promise.race([post, timeout])
      .then((r) => send({ type: "leadResult", ...r }))
      .catch(() => send({ type: "leadResult", ok: false }))
      .finally(() => clearTimeout(timer));
  }, [state.step, state.lead, state.leadAttempts, state.openedAt, send]);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAT_STORAGE_KEY, serializeChat({ open, state }));
    } catch {
      /* private mode / quota: the chat just won't survive navigation */
    }
  }, [open, state]);

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.messages.length, state.step, open]);

  // Focus into the panel when it opens (the text field on desktop; on touch the dialog, so the keyboard stays down).
  useEffect(() => {
    if (!open) return;
    const fine = typeof window.matchMedia === "function" && window.matchMedia("(pointer: fine)").matches;
    (fine ? input.current : dialog.current)?.focus({ preventScroll: true });
  }, [open]);

  const chips = quickReplies(state, lang);
  const busy = state.step === "greet" || state.step === "sending";
  const placeholder = t(state.step === "askName" ? "chat.placeholder.name" : state.step === "askPhone" ? "chat.placeholder.phone" : "chat.placeholder", lang);

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    send({ type: "text", text });
  }

  function linkProps(l: ChatLink) {
    return l.kind === "whatsapp" || l.kind === "map" ? { target: "_blank", rel: "noopener noreferrer" } : {};
  }
  const linkClass =
    "inline-flex min-h-11 items-center justify-center rounded-full border border-leaf/60 px-4 text-sm font-semibold text-leaf transition-colors hover:bg-leaf hover:text-base";
  const primaryClass = "inline-flex min-h-11 items-center justify-center rounded-full bg-[#25D366] px-4 text-sm font-semibold text-base transition-transform hover:scale-[1.02]";

  return (
    <section
      ref={dialog}
      role="dialog"
      aria-label={t("chat.title", lang)}
      tabIndex={-1}
      hidden={!open}
      data-lenis-prevent
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onMinimise();
        }
      }}
      className="mff-chat fixed inset-0 z-[75] flex flex-col overflow-hidden bg-[#122019] text-cream outline-none md:inset-auto md:right-[calc(1.5rem+var(--mff-sbw,0px))] md:bottom-24 md:h-[560px] md:max-h-[calc(100dvh-7.5rem)] md:w-[380px] md:rounded-3xl md:border md:border-cream/15 md:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-cream/10 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span aria-hidden className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-leaf text-lg text-base">
          🌿
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-lg leading-tight text-cream">{t("chat.title", lang)}</h2>
          <p className="truncate text-xs text-cream/60">Plant House Manakamana Nursery</p>
        </div>
        <button
          type="button"
          onClick={onMinimise}
          aria-label={t("chat.minimise", lang)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-cream/80 transition-colors hover:bg-cream/10 hover:text-cream"
        >
          <MinusIcon className="hidden md:block" />
          <CloseIcon className="md:hidden" />
        </button>
      </header>

      <div
        ref={log}
        role="log"
        aria-live="polite"
        aria-label={t("chat.log", lang)}
        data-lenis-prevent
        className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
      >
        {state.messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-2"}>
            <p
              className={
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md bg-leaf px-4 py-2.5 text-[0.95rem] leading-snug text-base"
                  : "max-w-[92%] rounded-2xl rounded-bl-md bg-cream/10 px-4 py-2.5 text-[0.95rem] leading-snug whitespace-pre-line text-cream"
              }
            >
              {m.text}
            </p>
            {m.links?.length ? (
              <div className="flex flex-wrap gap-2">
                {m.links.map((l) =>
                  l.kind === "page" ? (
                    <Link key={l.href} href={l.href} className={linkClass} onClick={() => isMobile() && onMinimise()}>
                      {l.label}
                    </Link>
                  ) : (
                    <a key={l.kind} href={l.href} {...linkProps(l)} className={l.kind === "whatsapp" ? primaryClass : linkClass}>
                      {l.label}
                    </a>
                  ),
                )}
              </div>
            ) : null}
          </div>
        ))}
        {busy ? (
          <div role="status" className="flex">
            <span className="mff-typing inline-flex items-center gap-1 rounded-2xl rounded-bl-md bg-cream/10 px-4 py-3.5">
              <span className="sr-only">{t("chat.typing", lang)}</span>
              <i aria-hidden /> <i aria-hidden /> <i aria-hidden />
            </span>
          </div>
        ) : null}
      </div>

      <div className="shrink-0 border-t border-cream/10 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {chips.length ? (
          <div className="mb-3 flex max-h-[12rem] md:max-h-[9.5rem] flex-wrap gap-1.5 overflow-y-auto overscroll-contain" data-lenis-prevent>
            {chips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => send({ type: "quick", id: c.id })}
                className="relative min-h-9 rounded-full border border-leaf/50 after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-[''] px-3 py-1 text-left text-[0.8125rem] text-cream transition-colors hover:bg-leaf hover:text-base"
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : null}
        <form onSubmit={submit} className="flex items-center gap-2">
          <input
            ref={input}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            type="text"
            inputMode={state.step === "askPhone" ? "tel" : "text"}
            autoComplete={state.step === "askName" ? "name" : state.step === "askPhone" ? "tel" : "off"}
            enterKeyHint="send"
            maxLength={500}
            className="h-12 min-w-0 flex-1 rounded-full border border-cream/20 bg-base px-4 text-base text-cream placeholder:text-cream/50 outline-none focus:border-leaf md:text-[0.95rem]"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="h-12 shrink-0 rounded-full bg-leaf px-5 text-sm font-semibold text-base transition-opacity disabled:opacity-40"
          >
            {t("chat.send", lang)}
          </button>
        </form>
      </div>
    </section>
  );
}
