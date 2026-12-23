import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { getStore } from "@/data/store";
import { isPermanentOrderId } from "@/lib/orderSession";
import type { PaymentInfo, PaymentQuery } from "@/components/checkout/PaymentBanner";
import { manualPayFor, type ManualPay } from "@/lib/paymentMode";
import { isOnlineOrder } from "@/lib/paymentState";
import { toOrderView, type OrderView } from "@/lib/orderView";
import { cookies } from "next/headers";
import { getCustomer } from "@/lib/customerSession";
import { PLACED_COOKIE, canReportFor, readPlacedOrders } from "@/lib/placedOrders";
import { canShowReportBox } from "@/lib/paymentReport";
import { OrderThanks } from "@/components/checkout/OrderThanks";

export async function generateMetadata({ params }: PageProps<"/[lang]/order/[id]">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("order.title", isLang(lang) ? lang : "en"), robots: { index: false } };
}

export default async function OrderPage({ params, searchParams }: PageProps<"/[lang]/order/[id]">) {
  const { lang, id } = await params;
  const sp = await searchParams;
  if (!isLang(lang)) notFound();
  let orderId = id;
  try {
    orderId = decodeURIComponent(id);
  } catch {
    /* malformed % escape: keep the raw id; it will not match a server id and shows "can't confirm" */
  }
  const q = Array.isArray(sp.payment) ? sp.payment[0] : sp.payment;
  const payment: PaymentQuery | null = q === "success" || q === "failed" || q === "pending" || q === "unavailable" ? q : null;

  // Payment facts come from the stored order, never from the URL (the banner hint in ?payment= can be forged).
  let pay: PaymentInfo | undefined;
  let phone: string | undefined;
  let manual: ManualPay | "fallback" | undefined;
  let view: OrderView | undefined;
  let report: { reported?: string } | undefined;
  if (isPermanentOrderId(orderId)) {
    try {
      const store = getStore();
      const order = await store.getOrder(orderId);
      if (order) {
        view = toOrderView(order);
        phone = (await store.getSettings()).phone || undefined;
      }
      if (order && order.payment !== "Cash on Delivery" && !isOnlineOrder(order)) {
        // Bank transfer, or eSewa saved without a gateway (a legacy Khalti order lands here too: generic fallback text): pay by hand to the owner's own details.
        manual = manualPayFor(order.payment, (await store.getSettings()).payments) ?? "fallback";
        // The "I've paid" box: only for the browser/customer that placed the order (reads cookies, so this page stays dynamic).
        // The stored report is never part of the public OrderView; only its own code goes back to its own owner.
        if (canShowReportBox(order)) {
          const placed = await readPlacedOrders((await cookies()).get(PLACED_COOKIE)?.value);
          const me = await getCustomer();
          if (canReportFor(order, { placed, customerId: me?.id })) report = { reported: order.paymentReport?.code };
        }
      } else if (order?.payment === "eSewa") {
        pay = {
          ...(order.paymentStatus ? { status: order.paymentStatus } : {}),
          ...(order.paymentStatus === "paid" && order.esewa?.refId ? { refId: order.esewa.refId } : {}),
          ...(order.paymentStatus === "paid" && order.esewa ? { env: order.esewa.env } : {}),
        };
      }
    } catch {
      /* page still renders without the payment details */
    }
  }
  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <OrderThanks lang={lang} id={orderId} payment={payment} pay={pay} phone={phone} manual={manual} order={view} report={report} />
    </div>
  );
}
