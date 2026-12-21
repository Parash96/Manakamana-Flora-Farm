"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { t, type Lang } from "@/i18n/t";
import { formatNumber } from "@/i18n/formatNumber";
import { Price } from "../Price";
import type { DeliveryQuoteState } from "./useDeliveryQuote";

// Leaflet touches `window` on import and is heavy: it is fetched only after the customer asks for the map.
const DeliveryMap = dynamic(() => import("./DeliveryMap"), {
  ssr: false,
  loading: () => <div className="h-[280px] animate-pulse rounded-xl bg-cream/10 md:h-[340px]" aria-hidden="true" />,
});

type Geo = "idle" | "locating" | "denied" | "fail";

export function DeliveryPicker({ lang, dq }: { lang: Lang; dq: DeliveryQuoteState }) {
  const [open, setOpen] = useState(false);
  const [geo, setGeo] = useState<Geo>("idle");
  const root = useRef<HTMLElement>(null);

  function useMine() {
    setOpen(true);
    if (!("geolocation" in navigator)) return setGeo("fail");
    setGeo("locating");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo("idle");
        dq.choose({ lat: Math.round(p.coords.latitude * 1e5) / 1e5, lng: Math.round(p.coords.longitude * 1e5) / 1e5 });
      },
      (e) => setGeo(e.code === 1 ? "denied" : "fail"),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const q = dq.quote;
  const problem =
    dq.status === "outside" ? t("delivery.outside", lang)
    : dq.status === "failed" ? t("delivery.failed", lang)
    : dq.status === "too-many" || dq.limited ? t("delivery.tooMany", lang)
    : dq.needPin && !dq.pin ? t("delivery.needPin", lang)
    : geo === "denied" ? t("delivery.geoDenied", lang)
    : geo === "fail" ? t("delivery.geoFail", lang)
    : "";
  const btn =
    "inline-flex min-h-12 items-center justify-center rounded-full border border-cream/40 px-5 font-semibold text-cream transition-colors hover:border-leaf hover:text-leaf disabled:opacity-60";

  return (
    <section ref={root} id="co-delivery" aria-labelledby="co-delivery-title" className="space-y-3 rounded-[1.25rem] border border-cream/15 bg-cream/[0.04] p-4 md:p-5">
      <div>
        <h2 id="co-delivery-title" className="font-heading text-xl">
          {t("delivery.title", lang)}
        </h2>
        <p className="mt-1 text-sm text-cream/70">{t("delivery.hint", lang)}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {!open ? (
          <button type="button" onClick={() => setOpen(true)} className={`${btn} bg-terracotta text-base hover:bg-[#d6825a] hover:text-base`}>
            {t("delivery.set", lang)}
          </button>
        ) : null}
        <button type="button" onClick={useMine} disabled={geo === "locating"} className={btn}>
          {geo === "locating" ? t("delivery.locating", lang) : t("delivery.useMine", lang)}
        </button>
      </div>
      {open ? (
        <div className="space-y-2">
          <DeliveryMap pin={dq.pin} onPick={dq.choose} label={t("delivery.mapLabel", lang)} />
          <p className="text-sm text-cream/70">{t("delivery.mapHelp", lang)}</p>
        </div>
      ) : null}
      <div aria-live="polite" className="min-h-6">
        {dq.status === "loading" ? <p className="text-sm text-cream/80">{t("delivery.checking", lang)}</p> : null}
        {q ? (
          <div className="rounded-xl border border-leaf/40 bg-leaf/10 p-3">
            {dq.changed ? <p className="mb-2 text-sm text-terracotta">{t("delivery.changed", lang)}</p> : null}
            <p className="font-semibold">
              {t("delivery.by", lang, { vehicle: t(q.vehicle === "car" ? "delivery.vehicle.car" : "delivery.vehicle.bike", lang) })}
              <span className="font-normal text-cream/80"> · {t("delivery.estimate", lang)} {t("delivery.distance", lang, { km: formatNumber(q.distanceKm, lang) })}</span>
            </p>
            {lang === "en" && q.vehicle === "car" ? <p className="text-sm text-cream/70">{q.reason}</p> : null}
            <p className="mt-1 flex items-baseline justify-between">
              <span>{t("delivery.charge", lang)}</span>
              <Price amount={q.fee} lang={lang} className="font-heading text-xl" />
            </p>
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="text-sm text-terracotta">
            {problem}
          </p>
        ) : null}
      </div>
    </section>
  );
}
