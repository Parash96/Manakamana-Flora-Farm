/**
 * Tiny decoupled bus between "Ask about this plant" buttons and the chat widget (Task 11).
 * Anyone can call openChat(); the widget subscribes with onOpenChat().
 */
export type OpenChatDetail = { productId?: string; topic?: string };

export const OPEN_CHAT_EVENT = "mff:open-chat";

export function openChat(detail: OpenChatDetail = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OpenChatDetail>(OPEN_CHAT_EVENT, { detail }));
}

export function onOpenChat(handler: (detail: OpenChatDetail) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (e: Event) => handler((e as CustomEvent<OpenChatDetail>).detail ?? {});
  window.addEventListener(OPEN_CHAT_EVENT, listener);
  return () => window.removeEventListener(OPEN_CHAT_EVENT, listener);
}
