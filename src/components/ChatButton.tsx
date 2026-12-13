"use client";

import { openChat } from "@/chat/chatBus";

/** Opens the chat widget (same bus as "Ask about this plant"). */
export function ChatButton({ label, className }: { label: string; className?: string }) {
  return (
    <button type="button" onClick={() => openChat({ topic: "contact" })} className={className}>
      {label}
    </button>
  );
}
