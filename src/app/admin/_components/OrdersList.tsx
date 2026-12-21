"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import type { ManualPayment, Order, OrderStatus } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { orderTotal } from "@/lib/orderTotal";
import { orderMessage } from "@/lib/orderMessage";
import { toWhatsAppNumber } from "@/lib/phone";
import { waUrl } from "@/lib/whatsapp";
import { setOrderStatus } from "../actions";
import { openOrder, setOrderPaid } from "../panelActions";
import { explainFailure } from "../_lib/failure";
import { nepalDateTime } from "../_lib/format";
import { byNewest, groupByNepalDay } from "../_lib/orderView";
import { derivePayment } from "@/lib/paymentState";
import { PaymentStatus } from "./PaymentStatus";
import { TelegramBadge } from "./TelegramBadge";
import { btnDanger, btnGhost, btnPrimary, errorText, input } from "./ui";

const STATUSES: { value: OrderStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "confirmed", label: "Confirmed" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label])) as Record<OrderStatus, string>;

/**
 * One order. Collapsed it shows what the owner scans for: id, date and time (Nepal), name, total,
 * payment badge and status. Opening it (the first time, for an order never opened) tells the server,
 * which sets seenAt. A never-opened new order is drawn at full strength with a "New" marker; every
 * other order is a little translucent until hovered, focused or open.
 */
function OrderRow({ order, nested = false, accountEmail }: { order: Order; nested?: boolean; accountEmail?: string }) {
  const Heading = nested ? "h3" : "h2";
  const router = useRouter();
  const [, startTransition] = useTransition();
  const detailsId = useId();
  const [status, setStatus] = useState(order.status);
  const [seen, setSeen] = useState(!!order.seenAt);
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState<ManualPayment | undefined>(order.manualPayment);
  const [confirmPay, setConfirmPay] = useState<"paid" | "unpaid" | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [payNote, setPayNote] = useState("");
  const [error, setError] = useState<ReactNode>(null);
  const wa = toWhatsAppNumber(order.phone);
  const fresh = !seen && status === "new";
  const q = order.deliveryQuote;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || seen) return;
    setSeen(true);
    try {
      await openOrder(order.id);
      startTransition(() => router.refresh()); // the menu badge counts unseen orders
    } catch {
      setSeen(false); // not saved: it stays "New" and the next open tries again
    }
  }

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

  // What the payment bar and the buttons are drawn from: the order as it is now (local status and paid mark).
  const live = { ...order, status, manualPayment: manual };
  const pay = derivePayment(live);
  const canMark = pay.source === null && pay.state !== "cancelled";
  const canUndo = pay.source === "owner";

  async function changePaid(paid: boolean) {
    setPayBusy(true);
    setError(null);
    try {
      const r = await setOrderPaid(order.id, paid);
      if (r.ok) {
        setManual(paid ? { paidAt: new Date().toISOString(), by: "owner" } : undefined);
        setPayNote(paid ? "Marked as paid" : "Marked as not paid");
        router.refresh();
      } else {
        setError(r.error);
      }
    } catch (e) {
      setError(await explainFailure(e, "Couldn't save the payment. Try again."));
    } finally {
      setPayBusy(false);
      setConfirmPay(null);
    }
  }

  const dim = !fresh && !open;
  return (
    <article
      aria-label={`Order ${order.id}`}
      data-state={fresh ? "new" : "seen"}
      className={`rounded-2xl border bg-white shadow-[0_1px_2px_rgba(15,26,20,0.05)] transition-opacity duration-200 focus-within:opacity-100 hover:opacity-100 ${
        fresh ? "border-leaf/60" : "border-base/10"
      } ${dim ? "opacity-70" : ""}`}
    >
      <Heading className="m-0 text-base font-normal">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={detailsId}
          data-order-toggle
          className="flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl p-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-base"
        >
          <span className="min-w-0 flex-1 basis-48">
            <span className="flex flex-wrap items-center gap-2">
              <span data-testid="order-id" className="font-heading text-lg font-semibold">{order.id}</span>
              {fresh && <span data-testid="new-marker" className="rounded-full bg-leaf px-2 py-0.5 text-xs font-bold text-base">New</span>}
            </span>
            <span className="block text-sm text-base/70">
              <time dateTime={order.createdAt}>{nepalDateTime(order.createdAt)}</time> · {order.name}
            </span>
          </span>
          <span className="text-right">
            <span className="block font-semibold">{formatNpr(orderTotal(order), "en")}</span>
            <span className="block text-xs text-base/70">{STATUS_LABEL[status]}</span>
          </span>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </Heading>
      {/* Payment status bar: next to the summary so it is visible without opening the order, for every payment method. */}
      <div className="-mt-2 flex flex-wrap items-center gap-2 px-4 pb-3" data-slot="payment-badge">
        <PaymentStatus order={live} />
        {canMark && confirmPay !== "paid" && (
          <button type="button" onClick={() => setConfirmPay("paid")} className={`${btnGhost} !min-h-11 !px-3 text-sm`}>
            Mark paid
          </button>
        )}
        <span role="status" aria-live="polite" className="sr-only">{payNote}</span>
      </div>
      {confirmPay && (
        <div role="group" aria-label="Confirm payment change" className="mx-4 mb-3 space-y-2 rounded-xl border border-base/15 bg-cream p-3">
          <p className="text-sm font-medium">
            {confirmPay === "paid"
              ? `Mark ${order.id} as paid (${pay.method === "Cash on Delivery" ? "cash on delivery" : pay.method})? It shows as "Paid · by owner".`
              : `Mark ${order.id} as not paid again? It goes back to pending.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={payBusy} onClick={() => changePaid(confirmPay === "paid")} className={confirmPay === "paid" ? btnPrimary : btnDanger}>
              {confirmPay === "paid" ? "Yes, mark paid" : "Yes, mark not paid"}
            </button>
            <button type="button" disabled={payBusy} onClick={() => setConfirmPay(null)} className={btnGhost}>Cancel</button>
          </div>
        </div>
      )}
      {error && !open && <p role="alert" className={`${errorText} mx-4 mb-3`}>{error}</p>}

      {open && (
        <div id={detailsId} className="space-y-3 border-t border-base/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${detailsId}-status`} className="text-sm font-medium">Status</label>
            <select id={`${detailsId}-status`} value={status} onChange={(e) => change(e.target.value as OrderStatus)} className={`${input} !w-auto`}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          {error && <p role="alert" className={errorText}>{error}</p>}
          <ul className="space-y-1 text-base">
            {order.items.map((it, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span>{it.name} ({it.optionLabel}) × {it.qty}</span>
                <span className="shrink-0 font-medium">{formatNpr(it.lineTotal, "en")}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-base/10 pt-2 text-sm">
            <p className="m-0 flex justify-between gap-3"><span>Plants</span><span>{formatNpr(order.subtotal, "en")}</span></p>
            {q ? (
              <p className="m-0 flex justify-between gap-3"><span>Delivery ({q.vehicle})</span><span>{formatNpr(q.fee, "en")}</span></p>
            ) : (
              <p className="m-0 text-base/70">Delivery: not charged on this order</p>
            )}
            <p className="m-0 flex justify-between gap-3 font-semibold"><span>Total</span><span>{formatNpr(orderTotal(order), "en")}</span></p>
            {q && (
              <p className="m-0 mt-1 text-base/70">
                {q.reason} · {q.distanceKm} km{q.routed ? "" : " (straight-line estimate)"} ·{" "}
                <a className="underline underline-offset-4" href={`https://www.openstreetmap.org/?mlat=${q.lat}&mlon=${q.lng}#map=17/${q.lat}/${q.lng}`} target="_blank" rel="noopener noreferrer">
                  Open pin on map
                </a>
              </p>
            )}
          </div>
          <dl className="grid gap-1 text-sm">
            <div><dt className="inline font-medium">Ordered: </dt><dd className="inline">{nepalDateTime(order.createdAt)}</dd></div>
            <div><dt className="inline font-medium">Customer: </dt><dd className="inline">{order.name}</dd></div>
            {accountEmail && <div><dt className="inline font-medium">Account: </dt><dd className="inline">{accountEmail}</dd></div>}
            <div><dt className="inline font-medium">Deliver to: </dt><dd className="inline">{order.address}, {order.area}</dd></div>
            <div><dt className="inline font-medium">Delivery date: </dt><dd className="inline">{order.deliveryDate}</dd></div>
            <div><dt className="inline font-medium">Payment: </dt><dd className="inline">{order.payment}</dd></div>
            {order.notes && <div><dt className="inline font-medium">Notes: </dt><dd className="inline">{order.notes}</dd></div>}
          </dl>
          <div className="flex flex-wrap gap-2">
            {canUndo && confirmPay !== "unpaid" && (
              <button type="button" onClick={() => setConfirmPay("unpaid")} className={btnGhost}>Undo paid</button>
            )}
            {wa && (
              <a className={btnGhost} href={waUrl(wa, orderMessage(order, "en"))} target="_blank" rel="noopener noreferrer">
                Message on WhatsApp
              </a>
            )}
            <a className={btnGhost} href={`tel:${order.phone}`}>Call {order.phone}</a>
          </div>
        </div>
      )}
      {!order.telegramSent && <div className="px-4 pb-4"><TelegramBadge /></div>}
    </article>
  );
}

/** Orders shown at first, and added by each "See more". */
export const PAGE_SIZE = 7;

/**
 * Newest first, 7 at a time with a "See more" button. `groupByDay` adds a heading per Nepal calendar day
 * (the order history view); the list is cut first, then grouped. Remount it (key) to reset the count.
 */
export function OrdersList({
  orders,
  groupByDay = false,
  empty = "No orders yet.",
  accountEmails,
}: {
  orders: Order[];
  groupByDay?: boolean;
  empty?: string;
  /** customerId -> account email, for orders placed while logged in (the email only, nothing else about the account). */
  accountEmails?: Record<string, string>;
}) {
  const emailOf = (o: Order) => (o.customerId ? accountEmails?.[o.customerId] : undefined);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const sorted = [...orders].sort(byNewest);
  const visible = sorted.slice(0, shown);
  const older = sorted.length - visible.length;

  useEffect(() => {
    if (focusIndex === null) return;
    root.current?.querySelectorAll<HTMLElement>("[data-order-toggle]")[focusIndex]?.focus();
    setFocusIndex(null);
  }, [focusIndex]);

  if (sorted.length === 0) return <p className="py-8 text-center text-base/70">{empty}</p>;
  const more = older > 0 && (
    <button
      type="button"
      onClick={() => {
        setFocusIndex(visible.length);
        setShown(shown + PAGE_SIZE);
      }}
      className={`${btnGhost} w-full`}
    >
      See more ({older} older)
    </button>
  );
  if (!groupByDay) {
    return (
      <div ref={root} className="space-y-3">
        {visible.map((o) => <OrderRow key={o.id} order={o} accountEmail={emailOf(o)} />)}
        {more}
      </div>
    );
  }
  const dayTotals = new Map(groupByNepalDay(sorted).map((g) => [g.key, g.orders.length]));
  return (
    <div ref={root} className="space-y-6">
      {groupByNepalDay(visible).map((g) => (
        <section key={g.key} aria-label={g.label} className="space-y-3">
          <h2 className="font-heading text-lg font-semibold text-base/80">
            {g.label} <span className="font-sans text-sm font-normal text-base/60">· {dayTotals.get(g.key)} order{dayTotals.get(g.key) === 1 ? "" : "s"}</span>
          </h2>
          {g.orders.map((o) => <OrderRow key={o.id} order={o} nested accountEmail={emailOf(o)} />)}
        </section>
      ))}
      {more}
    </div>
  );
}
