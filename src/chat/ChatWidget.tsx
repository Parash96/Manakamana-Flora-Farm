"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ChatIcon } from "@/components/icons";
import { t, type Lang } from "@/i18n/t";
import type { SearchIndex } from "@/search/index";
import type { CatalogEntry } from "@/shop/catalog";
import { onOpenChat, type OpenChatDetail } from "./chatBus";
import { CHAT_STORAGE_KEY, restoreChat, type ChatCtx } from "./machine";

// The panel (reducer, FAQ, search) is fetched on first open, so it costs the initial bundle nothing.
const ChatPanel = lazy(() => import("./ChatPanel"));

export interface ChatWidgetProps {
  lang: Lang;
  settings: ChatCtx["settings"];
  catalog: CatalogEntry[];
  searchIndex: SearchIndex;
}

/** Floating "Chat with us" launcher (bottom-right) + the lazily loaded panel. */
export function ChatWidget({ lang, settings, catalog, searchIndex }: ChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [request, setRequest] = useState<{ detail: OpenChatDetail; n: number } | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Resume an open conversation after navigation / language switch.
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(CHAT_STORAGE_KEY);
    } catch {
      /* storage blocked: start closed */
    }
    const snap = restoreChat(raw);
    if (snap.open) {
      setLoaded(true);
      setOpen(true);
    }
  }, []);

  useEffect(
    () =>
      onOpenChat((detail) => {
        setLoaded(true);
        setOpen(true);
        setRequest((r) => ({ detail, n: (r?.n ?? 0) + 1 }));
      }),
    [],
  );

  // Back to the launcher when the panel closes.
  useEffect(() => {
    if (wasOpen.current && !open) launcher.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  return (
    <>
      <button
        ref={launcher}
        type="button"
        onClick={() => {
          setLoaded(true);
          setOpen((o) => !o);
        }}
        aria-label={t("chat.open", lang)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-open={open}
        data-pulse={!loaded}
        className="mff-chat-launcher fixed right-[calc(1rem+var(--mff-sbw,0px))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] inline-flex h-14 w-14 items-center justify-center gap-2 rounded-full bg-leaf text-base shadow-[0_14px_34px_-10px_rgba(0,0,0,0.7)] transition-transform duration-200 hover:scale-105 active:scale-95 max-md:data-[open=true]:hidden md:right-[calc(1.5rem+var(--mff-sbw,0px))] md:bottom-6 md:w-auto md:px-5"
      >
        <ChatIcon width={24} height={24} />
        <span className="hidden text-sm font-semibold md:inline">{t("chat.title", lang)}</span>
      </button>
      {loaded ? (
        <Suspense fallback={null}>
          <ChatPanel
            lang={lang}
            settings={settings}
            catalog={catalog}
            index={searchIndex}
            open={open}
            request={request}
            onMinimise={() => setOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
