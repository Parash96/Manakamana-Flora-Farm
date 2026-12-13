"use client";

import { useState, type ReactNode } from "react";
import { toggleStock } from "../actions";
import { explainFailure } from "../_lib/failure";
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
  onError: (message: ReactNode) => void;
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function change(next: boolean) {
    setOn(next);
    setBusy(true);
    onError(null);
    try {
      await toggleStock(productId, optionKey, next);
    } catch (e) {
      setOn(!next);
      onError(await explainFailure(e, "Couldn't save that change. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  return <Switch checked={on} onChange={change} label={label} disabled={busy} />;
}
