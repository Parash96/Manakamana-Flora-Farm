"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Lead } from "@/data/types";
import { toWhatsAppNumber } from "@/lib/phone";
import { waUrl } from "@/lib/whatsapp";
import { setLeadStatus } from "../actions";
import { explainFailure } from "../_lib/failure";
import { nepalDateTime } from "../_lib/format";
import { Switch } from "./Switch";
import { TelegramBadge } from "./TelegramBadge";
import { btnGhost, card, errorText } from "./ui";

function leadReply(lead: Lead): string {
  const about = lead.question ? ` about: ${lead.question}` : "";
  return `Namaste ${lead.name}, thank you for contacting Plant House Manakamana Nursery${about}.`;
}

function LeadCard({ lead }: { lead: Lead }) {
  const router = useRouter();
  const [handled, setHandled] = useState(lead.status === "handled");
  const [error, setError] = useState<ReactNode>(null);
  const wa = toWhatsAppNumber(lead.phone);

  async function change(next: boolean) {
    setHandled(next);
    setError(null);
    try {
      await setLeadStatus(lead.id, next ? "handled" : "new");
      router.refresh();
    } catch (e) {
      setHandled(!next);
      setError(await explainFailure(e, "Couldn't save. Try again."));
    }
  }

  return (
    <article className={`${card} space-y-3 ${handled ? "opacity-70" : ""}`} aria-label={`Lead from ${lead.name}`}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">{lead.name}</h2>
          <p className="text-sm text-base/70">{nepalDateTime(lead.createdAt)}{lead.topic ? ` · ${lead.topic}` : ""}</p>
        </div>
        <div className="flex items-center gap-1 text-sm font-medium">
          <span aria-hidden>{handled ? "Handled" : "New"}</span>
          <Switch checked={handled} onChange={change} label={`${lead.name} handled`} />
        </div>
      </header>
      {error && <p role="alert" className={errorText}>{error}</p>}
      {lead.question && <p className="text-base">{lead.question}</p>}
      {lead.transcript.length > 0 && (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-2 font-medium">Chat transcript</summary>
          <ul className="space-y-1">
            {lead.transcript.map((l, i) => (
              <li key={i}><span className="font-medium">{l.role === "user" ? "Customer" : "Bot"}:</span> {l.text}</li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        {wa && (
          <a className={btnGhost} href={waUrl(wa, leadReply(lead))} target="_blank" rel="noopener noreferrer">
            Message on WhatsApp
          </a>
        )}
        <a className={btnGhost} href={`tel:${lead.phone}`}>Call {lead.phone}</a>
      </div>
      {!lead.telegramSent && <TelegramBadge />}
    </article>
  );
}

export function LeadsList({ leads }: { leads: Lead[] }) {
  const sorted = [...leads].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sorted.length === 0) return <p className="py-8 text-center text-base/70">No leads yet.</p>;
  return <div className="space-y-3">{sorted.map((l) => <LeadCard key={l.id} lead={l} />)}</div>;
}
