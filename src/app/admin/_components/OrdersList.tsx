"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Order, OrderStatus } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { orderMessage } from "@/lib/orderMessage";
import { toWhatsAppNumber } from "@/lib/phone";
import { waUrl } from "@/lib/whatsapp";
import { setOrderStatus } from "../actions";
import { explainFailure } from "../_lib/failure";
import { nepalDateTime } from "../_lib/format";
import { TelegramBadge } from "./TelegramBadge";
import { btnGhost, card, errorText, input } from "./ui";

const STATUSES: { value: OrderStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "confirmed", label: "Confirmed" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

function EsewaBadge({ order }: { order: Order }) {
  const status = order.paymentStatus ?? "pending";
  const tone = status === "paid" ? "bg-leaf/20 text-base" : status === "failed" ? "bg-terracotta/20 text-base" : "bg-base/10 text-base/80";
  return (
    <span data-testid="esewa-badge" className={`ml-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      {status === "paid" ? "Paid" : status === "failed" ? "Payment failed" : "Awaiting payment"}
      {status === "paid" && order.esewa?.env === "test" ? " (TEST)" : ""}
      {status === "paid" && order.esewa?.refId ? ` · ref ${order.esewa.refId}` : ""}
    </span>
  );
}

function OrderCard({ order }: { order: Order }) {
  const router = useRouter();
  const [status, setStatus] = useState(order.status);
  const [error, setError] = useState<ReactNode>(null);
  const wa = toWhatsAppNumber(order.phone);

  async function change(next: OrderStatus) {
    const prev = status;
    setStatus(next);
    setError(null);
    try {
      await setOrderStatus(order.id, next);
      router.refresh();
    } catch (e) {
      setStatus(prev);
      setError(await explainFailure(e, "Couldn't save the status. Try again."));
    }
  }

  return (
    <article className={`${card} space-y-3`} aria-label={`Order ${order.id}`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 data-testid="order-id" className="font-heading text-lg font-semibold">{order.id}</h2>
          <p className="text-sm text-base/70">{nepalDateTime(order.createdAt)} · {order.name}</p>
        </div>
        <select aria-label="Status" value={status} onChange={(e) => change(e.target.value as OrderStatus)} className={`${input} !w-auto`}>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </header>
      {error && <p role="alert" className={errorText}>{error}</p>}
      <ul className="space-y-1 text-base">
        {order.items.map((it, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span>{it.name} ({it.optionLabel}) × {it.qty}</span>
            <span className="shrink-0 font-medium">{formatNpr(it.lineTotal, "en")}</span>
          </li>
        ))}
      </ul>
      <p className="border-t border-base/10 pt-2 text-sm">
        <span className="font-semibold">Total (plants): {formatNpr(order.subtotal, "en")}</span>
        <br />
        <span className="text-base/70">Delivery: by distance (to be confirmed)</span>
      </p>
      <dl className="grid gap-1 text-sm">
        <div><dt className="inline font-medium">Deliver to: </dt><dd className="inline">{order.address}, {order.area}</dd></div>
        <div><dt className="inline font-medium">Date: </dt><dd className="inline">{order.deliveryDate}</dd></div>
        <div>
          <dt className="inline font-medium">Payment: </dt>
          <dd className="inline">
            {order.payment}
            {order.payment === "eSewa" && <EsewaBadge order={order} />}
          </dd>
        </div>
        {order.notes && <div><dt className="inline font-medium">Notes: </dt><dd className="inline">{order.notes}</dd></div>}
      </dl>
      <div className="flex flex-wrap gap-2">
        {wa && (
          <a className={btnGhost} href={waUrl(wa, orderMessage(order, "en"))} target="_blank" rel="noopener noreferrer">
            Message on WhatsApp
          </a>
        )}
        <a className={btnGhost} href={`tel:${order.phone}`}>Call {order.phone}</a>
      </div>
      {!order.telegramSent && <TelegramBadge />}
    </article>
  );
}

export function OrdersList({ orders }: { orders: Order[] }) {
  const sorted = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sorted.length === 0) return <p className="py-8 text-center text-base/70">No orders yet.</p>;
  return (
    <div className="space-y-3">
      {sorted.map((o) => <OrderCard key={o.id} order={o} />)}
    </div>
  );
}
