"use client";

import { useState } from "react";
import { toggleStock } from "../actions";
import { Switch } from "./Switch";

/** One-tap stock switch: flips immediately, rolls back (and reports) if the save fails. */
export function StockSwitch({
  productId,
  optionKey,
  initial,
  label,
  onError,
}: {
  productId: string;
  optionKey: string | null;
  initial: boolean;
  label: string;
  onError: (message: string | null) => void;
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function change(next: boolean) {
    setOn(next);
    setBusy(true);
    onError(null);
    try {
      await toggleStock(productId, optionKey, next);
    } catch {
      setOn(!next);
      onError("Couldn't save that change. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <Switch checked={on} onChange={change} label={label} disabled={busy} />;
}
