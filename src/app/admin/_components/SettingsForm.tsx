"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Settings } from "@/data/types";
import { saveSettings, sendTestAlert } from "../actions";
import type { SettingsInput } from "../_lib/types";
import { explainFailure } from "../_lib/failure";
import { withPaymentDefaults } from "@/lib/paymentMode";
import { Field } from "./Field";
import { QrField } from "./QrField";
import { Switch } from "./Switch";
import { btnGhost, btnPrimary, card, errorText, okText } from "./ui";

const blankBi = { en: "", ne: "" };

export function SettingsForm({ settings, telegramConfigured }: { settings: Settings; telegramConfigured: boolean }) {
  const router = useRouter();
  const [s, setS] = useState<SettingsInput>({
    whatsapp: settings.whatsapp,
    phone: settings.phone,
    email: settings.email,
    address: settings.address,
    mapQuery: settings.mapQuery,
    hours: settings.hours,
    social: settings.social,
    faq: settings.faq.map(({ q, a }) => ({ q, a })),
    offer: settings.offer,
    testimonials: settings.testimonials.map(({ name, text }) => ({ name, text })),
    payments: withPaymentDefaults(settings.payments),
  });
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: ReactNode } | null>(null);
  const [alertState, setAlertState] = useState<{ ok: boolean; text: ReactNode } | null>(null);
  const setPay = <B extends keyof SettingsInput["payments"]>(b: B, patch: Partial<SettingsInput["payments"][B]>) =>
    setS((p) => ({ ...p, payments: { ...p.payments, [b]: { ...p.payments[b], ...patch } } }));
  const set = <K extends keyof SettingsInput>(k: K, v: SettingsInput[K]) => setS((p) => ({ ...p, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      const r = await saveSettings(s);
      setResult(r.ok ? { ok: true, text: "Settings saved." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    } catch (e) {
      setResult({ ok: false, text: await explainFailure(e, "Couldn't save. Check your connection and try again.") });
    } finally {
      setSaving(false);
    }
  }

  async function testAlert() {
    setAlertState(null);
    try {
      const r = await sendTestAlert();
      setAlertState(r.ok ? { ok: true, text: "Test alert sent. Check Telegram." } : { ok: false, text: r.error });
    } catch (e) {
      setAlertState({ ok: false, text: await explainFailure(e, "Couldn't send the test alert.") });
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Contact</h2>
        <Field label="WhatsApp number" value={s.whatsapp} onChange={(v) => set("whatsapp", v)} inputMode="tel" placeholder="98XXXXXXXX" hint="Nepali mobile number. Leave empty to hide WhatsApp buttons." />
        {settings.whatsapp && (
          <a href={`https://wa.me/${settings.whatsapp}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
            Test WhatsApp
          </a>
        )}
        <Field label="Phone number" value={s.phone} onChange={(v) => set("phone", v)} inputMode="tel" />
        <Field label="Email" value={s.email} onChange={(v) => set("email", v)} inputMode="email" type="email" />
        <Field label="Address" value={s.address} onChange={(v) => set("address", v)} />
        <Field label="Map location" value={s.mapQuery} onChange={(v) => set("mapQuery", v)} hint="An address or place name that Google Maps understands." />
      </section>

      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Payment details</h2>
        <p className="text-sm text-base/70">
          Shown to customers on their order page after they order, so only enter details meant for customers paying you. A block appears only when its switch is on and the account number / ID is filled in. You can change these any time; no code change is needed. You confirm each payment yourself and mark the order paid.
        </p>

        <fieldset className="space-y-3 rounded-xl border border-base/15 p-3">
          <legend className="px-1 text-sm font-medium">Bank transfer</legend>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">Show bank details to customers</span>
            <Switch checked={s.payments.bank.show} onChange={(v) => setPay("bank", { show: v })} label="Show bank details to customers" />
          </div>
          <Field label="Bank name" value={s.payments.bank.bankName} onChange={(v) => setPay("bank", { bankName: v })} />
          <Field label="Account holder name" value={s.payments.bank.accountName} onChange={(v) => setPay("bank", { accountName: v })} />
          <Field label="Account number" value={s.payments.bank.accountNumber} onChange={(v) => setPay("bank", { accountNumber: v })} inputMode="text" />
          <Field label="Branch" value={s.payments.bank.branch} onChange={(v) => setPay("bank", { branch: v })} />
          <QrField label="Bank / Fonepay QR" url={s.payments.bank.qrUrl} onChange={(v) => setPay("bank", { qrUrl: v })} slug="qr-bank" />
        </fieldset>

        <fieldset className="space-y-3 rounded-xl border border-base/15 p-3">
          <legend className="px-1 text-sm font-medium">eSewa (pay to our eSewa ID)</legend>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">Show eSewa details to customers</span>
            <Switch checked={s.payments.esewa.show} onChange={(v) => setPay("esewa", { show: v })} label="Show eSewa details to customers" />
          </div>
          <Field label="eSewa ID (mobile number)" value={s.payments.esewa.id} onChange={(v) => setPay("esewa", { id: v })} inputMode="tel" hint="Used while online eSewa checkout is not switched on." />
          <Field label="eSewa account holder name" value={s.payments.esewa.name} onChange={(v) => setPay("esewa", { name: v })} />
          <QrField label="eSewa QR" url={s.payments.esewa.qrUrl} onChange={(v) => setPay("esewa", { qrUrl: v })} slug="qr-esewa" />
        </fieldset>

        <fieldset className="space-y-3 rounded-xl border border-base/15 p-3">
          <legend className="px-1 text-sm font-medium">Khalti (pay to our Khalti ID)</legend>
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">Show Khalti details to customers</span>
            <Switch checked={s.payments.khalti.show} onChange={(v) => setPay("khalti", { show: v })} label="Show Khalti details to customers" />
          </div>
          <Field label="Khalti ID (mobile number)" value={s.payments.khalti.id} onChange={(v) => setPay("khalti", { id: v })} inputMode="tel" />
          <Field label="Khalti account holder name" value={s.payments.khalti.name} onChange={(v) => setPay("khalti", { name: v })} />
          <QrField label="Khalti QR" url={s.payments.khalti.qrUrl} onChange={(v) => setPay("khalti", { qrUrl: v })} slug="qr-khalti" />
        </fieldset>
      </section>

      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Opening hours</h2>
        <Field label="Hours (English)" value={s.hours.en} onChange={(v) => set("hours", { ...s.hours, en: v })} />
        <Field label="Hours (Nepali)" value={s.hours.ne} onChange={(v) => set("hours", { ...s.hours, ne: v })} />
      </section>

      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Social links</h2>
        {(["facebook", "instagram", "tiktok"] as const).map((k) => (
          <Field key={k} label={k[0].toUpperCase() + k.slice(1)} value={s.social[k]} onChange={(v) => set("social", { ...s.social, [k]: v })} placeholder="https://" />
        ))}
      </section>

      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Offer banner</h2>
        <div className="flex items-center justify-between">
          <span className="font-medium">Show the offer banner</span>
          <Switch checked={s.offer.enabled} onChange={(v) => set("offer", { ...s.offer, enabled: v })} label="Show the offer banner" />
        </div>
        <Field label="Offer text (English)" value={s.offer.text.en} onChange={(v) => set("offer", { ...s.offer, text: { ...s.offer.text, en: v } })} />
        <Field label="Offer text (Nepali)" value={s.offer.text.ne} onChange={(v) => set("offer", { ...s.offer, text: { ...s.offer.text, ne: v } })} />
      </section>

      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">FAQ</h2>
        {s.faq.map((f, i) => (
          <fieldset key={i} className="space-y-3 rounded-xl border border-base/15 p-3">
            <legend className="px-1 text-sm font-medium">Question {i + 1}</legend>
            <Field label="Question (English)" value={f.q.en} onChange={(v) => set("faq", s.faq.map((x, j) => (j === i ? { ...x, q: { ...x.q, en: v } } : x)))} />
            <Field label="Question (Nepali)" value={f.q.ne} onChange={(v) => set("faq", s.faq.map((x, j) => (j === i ? { ...x, q: { ...x.q, ne: v } } : x)))} />
            <Field label="Answer (English)" multiline value={f.a.en} onChange={(v) => set("faq", s.faq.map((x, j) => (j === i ? { ...x, a: { ...x.a, en: v } } : x)))} />
            <Field label="Answer (Nepali)" multiline value={f.a.ne} onChange={(v) => set("faq", s.faq.map((x, j) => (j === i ? { ...x, a: { ...x.a, ne: v } } : x)))} />
            <button type="button" className="min-h-11 text-sm font-medium text-red-800 underline" onClick={() => set("faq", s.faq.filter((_, j) => j !== i))}>
              Remove question {i + 1}
            </button>
          </fieldset>
        ))}
        <button type="button" className={btnGhost} onClick={() => set("faq", [...s.faq, { q: blankBi, a: blankBi }])}>Add a question</button>
      </section>

      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Testimonials</h2>
        <p className="text-sm text-base/70">Only add real customer words. The section stays hidden on the site while this list is empty.</p>
        {s.testimonials.map((t, i) => (
          <fieldset key={i} className="space-y-3 rounded-xl border border-base/15 p-3">
            <legend className="px-1 text-sm font-medium">Testimonial {i + 1}</legend>
            <Field label="Customer name" value={t.name} onChange={(v) => set("testimonials", s.testimonials.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
            <Field label="Words (English)" multiline value={t.text.en} onChange={(v) => set("testimonials", s.testimonials.map((x, j) => (j === i ? { ...x, text: { ...x.text, en: v } } : x)))} />
            <Field label="Words (Nepali)" multiline value={t.text.ne} onChange={(v) => set("testimonials", s.testimonials.map((x, j) => (j === i ? { ...x, text: { ...x.text, ne: v } } : x)))} />
            <button type="button" className="min-h-11 text-sm font-medium text-red-800 underline" onClick={() => set("testimonials", s.testimonials.filter((_, j) => j !== i))}>
              Remove testimonial {i + 1}
            </button>
          </fieldset>
        ))}
        <button type="button" className={btnGhost} onClick={() => set("testimonials", [...s.testimonials, { name: "", text: blankBi }])}>Add a testimonial</button>
      </section>

      <div className="sticky bottom-20 z-10 space-y-2 md:bottom-4">
        {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? okText : errorText}>{result.text}</p>}
        <button type="submit" disabled={saving} className={`${btnPrimary} w-full shadow-lg`}>{saving ? "Saving…" : "Save settings"}</button>
      </div>

      <section className={`${card} space-y-3`}>
        <h2 className="text-xl font-semibold">Telegram alerts</h2>
        <p className="text-base/80">
          {telegramConfigured ? "Telegram is configured." : "Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID on the server."}
        </p>
        <button type="button" className={btnGhost} onClick={testAlert}>Send test alert</button>
        {alertState && <p role={alertState.ok ? "status" : "alert"} className={alertState.ok ? okText : errorText}>{alertState.text}</p>}
      </section>
    </form>
  );
}
