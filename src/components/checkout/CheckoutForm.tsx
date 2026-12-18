"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useCart } from "@/cart/useCart";
import type { CartLine } from "@/cart/cartStore";
import type { RepriceNotice } from "@/cart/reprice";
import { customerSchema, nepalTomorrow } from "@/data/schemas";
import { CHECKOUT_AREAS, ORDER_AREAS, PAYMENT_METHODS, type OrderItem } from "@/data/types";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { isMobileDevice, reserveWindow, type ReservedWindow } from "@/lib/openUrl";
import { saveHandoff } from "@/lib/orderSession";
import { ESEWA_ACTIONS, submitToEsewa } from "@/lib/esewaClient";
import { goToKhalti, isKhaltiPaymentUrl } from "@/lib/khaltiClient";
import { orderMessage, tempOrderId, type DraftOrder } from "@/lib/orderMessage";
import { waUrl } from "@/lib/whatsapp";
import { waNumber } from "@/lib/waNumber";
import type { PayMode } from "@/lib/paymentMode";
import { WhatsAppGlyph, LeafPlaceholder } from "../icons";
import { OrderSummary } from "./OrderSummary";

const FIELDS = ["name", "phone", "email", "address", "area", "deliveryDate", "payment", "notes"] as const;
type Field = (typeof FIELDS)[number];
type Values = Record<Field, string>;
type Errors = Partial<Record<Field, string>>;

const PAY_KEY: Record<(typeof PAYMENT_METHODS)[number], DictKey> = {
  "Cash on Delivery": "pay.cod",
  eSewa: "pay.esewa",
  Khalti: "pay.khalti",
  "Bank Transfer": "pay.bank",
};

/** Server-derived (booleans only, never keys): how each method works today. Defaults keep eSewa online. */
export type PayModes = Record<(typeof PAYMENT_METHODS)[number], PayMode>;
const DEFAULT_MODES: PayModes = { "Cash on Delivery": "cod", eSewa: "online", Khalti: "whatsapp", "Bank Transfer": "whatsapp" };

function optionLabel(m: (typeof PAYMENT_METHODS)[number], mode: PayMode, lang: Lang): string {
  if (m === "eSewa" && mode === "online") return t("pay.opt.esewaOnline", lang);
  if (m === "eSewa" && mode === "manual") return t("pay.opt.esewaManual", lang);
  if (m === "Khalti" && mode === "online") return t("pay.opt.khaltiOnline", lang);
  if (m === "Khalti" && mode === "manual") return t("pay.opt.khaltiManual", lang);
  if (m === "Bank Transfer" && mode === "manual") return t("pay.opt.bankManual", lang);
  return t(PAY_KEY[m], lang);
}

const initial: Values = {
  name: "",
  phone: "",
  email: "",
  address: "",
  area: "Pokhara",
  deliveryDate: "",
  payment: "Cash on Delivery",
  notes: "",
};

const isField = (k: string): k is Field => (FIELDS as readonly string[]).includes(k);

/** Same rules as the server (shared schema); messages come from the dictionary, per field. */
function validate(values: Values, lang: Lang) {
  const parsed = customerSchema(new Date()).safeParse(values);
  if (parsed.success) return { ok: true as const, data: parsed.data };
  const errors: Errors = {};
  for (const issue of parsed.error.issues) {
    const k = String(issue.path[0]);
    if (isField(k)) errors[k] ??= t(`checkout.err.${k}`, lang);
  }
  return { ok: false as const, errors };
}

type Problem =
  | { kind: "failed"; waHref: string | null }
  | { kind: "too-many"; waHref: string | null }
  | { kind: "changed" };

const inputClass =
  "h-12 w-full rounded-xl border bg-cream/[0.06] px-4 text-base text-cream outline-none transition-colors placeholder:text-cream/40 hover:border-cream/50 focus-visible:border-leaf aria-[invalid=true]:border-terracotta";

function FieldBox({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-cream/90">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-cream/60">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-terracotta">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function CheckoutForm({ lang, whatsapp, phone, modes = DEFAULT_MODES }: { lang: Lang; whatsapp: string; phone: string; modes?: PayModes }) {
  const router = useRouter();
  const { lines, ready, catalog, subtotal, replaceLines, clear } = useCart();
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [hp, setHp] = useState("");
  const [sending, setSending] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [redirecting, setRedirecting] = useState<{ lines: CartLine[]; subtotal: number; id: string } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [notices, setNotices] = useState<RepriceNotice[]>([]);
  const [removed, setRemoved] = useState<CartLine[]>([]);
  const [minDate, setMinDate] = useState("");
  const [focusReq, setFocusReq] = useState<{ field: Field; n: number } | null>(null);
  const shownAt = useRef(0);
  const busy = useRef(false);
  const refs = useRef<Partial<Record<Field, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null>>>({});

  useEffect(() => {
    shownAt.current = Date.now();
    setMinDate(nepalTomorrow(new Date()));
  }, []);

  // Back from eSewa / Khalti restores this page from the bfcache with the button stuck: send them to their order instead.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && redirecting) router.replace(localePath(lang, `/order/${redirecting.id}?payment=failed`));
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [redirecting, router, lang]);

  useEffect(() => {
    if (focusReq) refs.current[focusReq.field]?.focus();
  }, [focusReq]);

  const set = (f: Field) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [f]: e.target.value }));
    if (errors[f]) setErrors((x) => ({ ...x, [f]: undefined }));
  };

  const focusFirst = (errs: Errors) => {
    const first = FIELDS.find((f) => errs[f]);
    if (first) setFocusReq((r) => ({ field: first, n: (r?.n ?? 0) + 1 }));
  };

  /** Message built in the browser for when the server could not be reached. Marked as not recorded. */
  function offlineLink(data: { name: string; phone: string; email?: string; address: string; area: (typeof ORDER_AREAS)[number]; deliveryDate: string; payment: (typeof PAYMENT_METHODS)[number]; notes?: string }): string | null {
    const number = whatsapp.trim() ? waNumber(whatsapp) : "";
    if (!number) return null;
    const items: OrderItem[] = lines.map((l) => {
      const p = catalog.get(l.productId);
      const o = p?.options.find((x) => x.key === l.optionKey);
      return {
        productId: l.productId,
        name: p?.name ?? l.slug,
        optionKey: l.optionKey,
        optionLabel: o?.label.en ?? l.optionKey,
        unitPrice: l.unitPrice,
        qty: l.qty,
        lineTotal: l.unitPrice * l.qty,
      };
    });
    const draft: DraftOrder = {
      id: tempOrderId(new Date()),
      name: data.name,
      phone: data.phone,
      ...(data.email ? { email: data.email } : {}),
      address: data.address,
      area: data.area,
      deliveryDate: data.deliveryDate,
      payment: data.payment,
      ...(data.notes?.trim() ? { notes: data.notes.trim() } : {}),
      items,
      subtotal: items.reduce((s, i) => s + i.lineTotal, 0),
      delivery: "by-distance",
      lang,
    };
    return waUrl(number, orderMessage(draft, lang, { temporary: true }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current || lines.length === 0) return;
    const v = validate(values, lang);
    if (!v.ok) {
      setErrors(v.errors);
      setProblem(null);
      focusFirst(v.errors);
      return;
    }
    busy.current = true;
    setSending(true);
    setErrors({});
    setProblem(null);
    setNotices([]);
    setRemoved([]);

    // Desktop: reserve the WhatsApp tab now, while we are still inside the click (popup blockers).
    const mobile = isMobileDevice();
    // Online eSewa orders leave this tab for eSewa, so no WhatsApp window is opened for them.
    const win: ReservedWindow | null = mobile || (v.data.payment === "eSewa" && modes.eSewa === "online") ? null : reserveWindow();
    const snapshot = lines;
    const fail = (p: Problem) => {
      win?.close();
      setProblem(p);
      busy.current = false;
      setSending(false);
    };

    let res: Response;
    try {
      res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lines: snapshot,
          customer: v.data,
          lang,
          hp,
          elapsedMs: Math.max(0, Date.now() - shownAt.current),
        }),
      });
    } catch {
      return fail({ kind: "failed", waHref: offlineLink(v.data) });
    }

    let body: Record<string, unknown> = {};
    try {
      body = (await res.json()) as Record<string, unknown>;
    } catch {
      /* non-JSON body */
    }

    if (res.status === 201 && typeof body.id === "string" && body.id) {
      const wa = typeof body.waUrl === "string" && body.waUrl.startsWith("https://wa.me/") ? body.waUrl : null;
      // eSewa without a gateway (manual) is a normal order below: the order page shows our eSewa ID / QR.
      if (v.data.payment === "eSewa" && (body.esewa || body.esewaUnavailable)) {
        saveHandoff(body.id, { waUrl: wa, auto: false });
        if (body.esewa) {
          const action = (body.esewa as { action?: unknown }).action;
          if (typeof action === "string" && ESEWA_ACTIONS.includes(action)) {
            setRedirecting({ lines: snapshot, subtotal: snapshot.reduce((n, l) => n + l.unitPrice * l.qty, 0), id: body.id });
            clear();
            if (submitToEsewa(body.esewa)) return; // stay "sending" while we leave the page
            setRedirecting(null);
          }
        }
        // eSewa could not be started (not configured / bad response): the order is saved, the order page says so.
        setPlaced(true);
        clear();
        router.push(localePath(lang, `/order/${body.id}?payment=unavailable`));
        return;
      }
      if (v.data.payment === "Khalti" && typeof (body.khalti as { paymentUrl?: unknown } | undefined)?.paymentUrl === "string") {
        // Configured Khalti: pay online, so no WhatsApp window. (Not configured: the plain "arranged over WhatsApp" path below.)
        const url = (body.khalti as { paymentUrl: string }).paymentUrl;
        win?.close();
        saveHandoff(body.id, { waUrl: wa, auto: false });
        if (isKhaltiPaymentUrl(url)) {
          setRedirecting({ lines: snapshot, subtotal: snapshot.reduce((n, l) => n + l.unitPrice * l.qty, 0), id: body.id });
          clear();
          if (goToKhalti(url)) return; // stay "sending" while we leave the page
          setRedirecting(null);
        }
        setPlaced(true);
        clear();
        router.push(localePath(lang, `/order/${body.id}?payment=unavailable`));
        return;
      }
      if (v.data.payment === "Khalti" && body.khaltiUnavailable) {
        // Khalti is set up but could not be started: the order is saved, the order page says so.
        win?.close();
        saveHandoff(body.id, { waUrl: wa, auto: false });
        setPlaced(true);
        clear();
        router.push(localePath(lang, `/order/${body.id}?payment=unavailable`));
        return;
      }
      saveHandoff(body.id, { waUrl: wa, auto: mobile && !!wa });
      if (win) {
        if (wa) win.go(wa);
        else win.close();
      }
      setPlaced(true); // keeps the empty-cart state from flashing while we leave
      clear();
      router.push(localePath(lang, `/order/${body.id}`));
      return; // stay "sending" while we leave the page
    }
    if (res.status === 429) return fail({ kind: "too-many", waHref: v.ok ? offlineLink(v.data) : null });
    if (res.status === 422 && body.errors && typeof body.errors === "object") {
      const errs: Errors = {};
      for (const k of Object.keys(body.errors)) {
        if (!isField(k)) continue;
        errs[k] = k === "payment" && (body.errors as Record<string, unknown>)[k] === "khalti-min" ? t("checkout.err.khaltiMin", lang) : t(`checkout.err.${k}`, lang);
      }
      if (Object.keys(errs).length > 0) {
        win?.close();
        setErrors(errs);
        focusFirst(errs);
        busy.current = false;
        setSending(false);
        return;
      }
      // 422 with nothing we can show on a field (e.g. `lines`): still not saved, so offer the fallback.
      return fail({ kind: "failed", waHref: offlineLink(v.data) });
    }
    if (res.status === 409 && Array.isArray(body.notices)) {
      const list = body.notices as RepriceNotice[];
      let next: CartLine[];
      if (Array.isArray(body.lines)) next = body.lines as CartLine[];
      else next = snapshot.filter((l) => !list.some((n) => n.kind !== "price" && n.productId === l.productId && n.optionKey === l.optionKey));
      const keep = new Set(next.map((l) => `${l.productId}:${l.optionKey}`));
      setRemoved(snapshot.filter((l) => !keep.has(`${l.productId}:${l.optionKey}`)));
      setNotices(list);
      replaceLines(next);
      return fail({ kind: "changed" });
    }
    // 5xx, 202 (honeypot), 413, 400, anything unexpected: the server did not save it.
    return fail({ kind: "failed", waHref: v.ok ? offlineLink(v.data) : null });
  }

  if (!ready || placed) return <div className="min-h-64" aria-busy="true" />;

  if (lines.length === 0 && removed.length === 0 && !redirecting) {
    return (
      <div className="flex flex-col items-center gap-5 rounded-[1.5rem] border border-cream/15 px-6 py-16 text-center">
        <LeafPlaceholder className="h-14 w-14 text-leaf/70" />
        <p className="max-w-md text-lg text-cream/80">{t("cart.empty", lang)}</p>
        <Link href={localePath(lang, "/shop")} className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-7 font-semibold text-base transition-colors hover:bg-[#d6825a]">
          {t("common.shopPlants", lang)}
        </Link>
      </div>
    );
  }

  const bind = (f: Field) => ({
    id: `co-${f}`,
    name: f,
    value: values[f],
    onChange: set(f),
    "aria-invalid": errors[f] ? (true as const) : undefined,
    "aria-describedby": errors[f] ? `co-${f}-error` : undefined,
    ref: (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null) => {
      refs.current[f] = el;
    },
    className: `${inputClass} ${errors[f] ? "border-terracotta" : "border-cream/25"}`,
  });

  const problemText = (() => {
    if (!problem) return "";
    if (problem.kind === "too-many") return phone ? t("checkout.tooManyPhone", lang, { phone }) : t("checkout.tooMany", lang);
    if (problem.kind === "failed") {
      if (problem.waHref) return t("checkout.notConfirmedBody", lang);
      return phone ? t("checkout.notConfirmedPhone", lang, { phone }) : t("checkout.notConfirmedNoContact", lang);
    }
    return "";
  })();

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-12">
      <form onSubmit={submit} noValidate className="space-y-5">
        {problem?.kind === "changed" ? (
          <p role="status" className="rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-3 text-sm">
            {t("checkout.changedNotice", lang)}
          </p>
        ) : null}

        <FieldBox id="co-name" label={t("checkout.name", lang)} error={errors.name}>
          <input {...bind("name")} type="text" autoComplete="name" required />
        </FieldBox>
        <FieldBox id="co-phone" label={t("checkout.phone", lang)} error={errors.phone}>
          <input {...bind("phone")} type="tel" inputMode="tel" autoComplete="tel" required />
        </FieldBox>
        <FieldBox id="co-email" label={t("checkout.email", lang)} error={errors.email}>
          <input {...bind("email")} type="email" autoComplete="email" />
        </FieldBox>
        <FieldBox id="co-address" label={t("checkout.address", lang)} error={errors.address}>
          <textarea {...bind("address")} rows={3} autoComplete="street-address" required className={`${bind("address").className} h-auto py-3`} />
        </FieldBox>
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldBox id="co-area" label={t("checkout.area", lang)} error={errors.area}>
            <select {...bind("area")}>
              {CHECKOUT_AREAS.map((a) => (
                <option key={a} value={a} className="bg-base text-cream">
                  {t(`area.${a}`, lang)}
                </option>
              ))}
            </select>
          </FieldBox>
          <FieldBox id="co-deliveryDate" label={t("checkout.date", lang)} hint={t("checkout.dateHelp", lang)} error={errors.deliveryDate}>
            <input {...bind("deliveryDate")} type="date" min={minDate || undefined} required aria-describedby={errors.deliveryDate ? "co-deliveryDate-error" : "co-deliveryDate-hint"} />
          </FieldBox>
        </div>
        <FieldBox id="co-payment" label={t("checkout.payment", lang)} error={errors.payment}>
          <select {...bind("payment")}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m} className="bg-base text-cream">
                {optionLabel(m, modes[m], lang)}
              </option>
            ))}
          </select>
        </FieldBox>
        <FieldBox id="co-notes" label={t("checkout.notes", lang)} error={errors.notes}>
          <textarea {...bind("notes")} rows={3} className={`${bind("notes").className} h-auto py-3`} />
        </FieldBox>

        {/* Honeypot: real people never see or reach it; bots that fill every input give themselves away. */}
        <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", top: "auto", width: 1, height: 1, overflow: "hidden" }}>
          <label>
            {t("checkout.website", lang)}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
          </label>
        </div>

        {problem && problem.kind !== "changed" ? (
          <div role="alert" className="rounded-xl border border-terracotta/60 bg-terracotta/10 p-4">
            <p className="font-heading text-xl">{t("checkout.notConfirmedTitle", lang)}</p>
            <p className="mt-1.5 text-cream/90">{problemText}</p>
            {problem.waHref ? (
              <a
                href={problem.waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#25D366] px-6 font-semibold text-[#08210f] transition-transform active:scale-[0.98]"
              >
                <WhatsAppGlyph width={22} height={22} />
                {t("checkout.sendWa", lang)}
              </a>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <button
            type="submit"
            disabled={sending || lines.length === 0}
            className="inline-flex min-h-12 min-w-48 items-center justify-center rounded-full bg-terracotta px-8 font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-[#d6825a] active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
          >
            {redirecting ? t(values.payment === "Khalti" ? "checkout.redirectingKhalti" : "checkout.redirectingEsewa", lang) : sending ? t("checkout.placing", lang) : t("checkout.place", lang)}
          </button>
          <Link href={localePath(lang, "/cart")} className="relative text-sm text-cream/80 after:absolute after:-inset-y-3 after:inset-x-0 after:content-[''] hover:text-leaf">
            {t("checkout.backToCart", lang)}
          </Link>
        </div>
      </form>

      <div className="lg:sticky lg:top-28">
        <OrderSummary lines={redirecting ? redirecting.lines : lines} removed={removed} notices={notices} catalog={catalog} subtotal={redirecting ? redirecting.subtotal : subtotal} lang={lang} />
      </div>
    </div>
  );
}
