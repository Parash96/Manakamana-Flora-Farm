"use client";

import { useRef, useState, type ReactNode } from "react";
import { setOptionPrice } from "../actions";
import { explainFailure } from "../_lib/failure";

type Status = "idle" | "saving" | "saved" | "error";

/**
 * A size's price, editable right on the products list. Saves on blur or Enter, shows Saved / Not saved,
 * puts the old number back on any error, and does nothing when the number did not change.
 */
export function OptionPriceInput({
  productId,
  optionKey,
  price,
  label,
  onError,
}: {
  productId: string;
  optionKey: string;
  price: number;
  label: string;
  onError: (message: ReactNode) => void;
}) {
  const [saved, setSaved] = useState(price); // last price known to be stored
  const [text, setText] = useState(String(price));
  const [seenProp, setSeenProp] = useState(price);
  const [status, setStatus] = useState<Status>("idle");
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The list was refreshed with a different stored price: follow it.
  if (price !== seenProp) {
    setSeenProp(price);
    setSaved(price);
    setText(String(price));
  }

  const flash = (s: Status) => {
    setStatus(s);
    if (timer.current) clearTimeout(timer.current);
    if (s === "saved") timer.current = setTimeout(() => setStatus("idle"), 2000);
  };

  async function commit() {
    if (busy.current) return; // Enter then blur: the first one is already saving
    const next = text.trim() === "" ? 0 : Number(text);
    if (next === saved && text.trim() !== "") {
      setText(String(saved));
      return;
    }
    if (!(Number.isInteger(next) && next >= 1)) {
      setText(String(saved));
      flash("error");
      onError("Enter a whole price above Rs. 0.");
      return;
    }
    busy.current = true;
    setStatus("saving");
    onError(null);
    try {
      const r = await setOptionPrice(productId, optionKey, next);
      if (r.ok) {
        setSaved(r.price);
        setText(String(r.price));
        flash("saved");
      } else {
        setText(String(saved));
        flash("error");
        onError(r.error);
      }
    } catch (e) {
      setText(String(saved));
      flash("error");
      onError(await explainFailure(e, "Couldn't save that price. Check your connection and try again."));
    } finally {
      busy.current = false;
    }
  }

  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      <span aria-hidden className="text-sm text-base/70">Rs.</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void commit();
          }
        }}
        className="min-h-11 w-full min-w-0 rounded-xl border border-base/25 bg-white px-2.5 py-1.5 text-[16px] font-semibold text-base focus:border-base focus:outline-none focus-visible:ring-2 focus-visible:ring-leaf"
      />
      <span role="status" aria-live="polite" className="w-14 shrink-0 text-xs">
        {status === "saving" ? <span className="text-base/60">Saving…</span> : null}
        {status === "saved" ? <span className="font-medium text-[#2f6b2f]">Saved</span> : null}
        {status === "error" ? <span className="font-medium text-red-800">Not saved</span> : null}
      </span>
    </span>
  );
}
