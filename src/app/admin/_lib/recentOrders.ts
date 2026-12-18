import "server-only";
import { cache } from "react";
import { getStore } from "@/data/store";
import { HISTORY_MAX_DAYS } from "./orderView";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Orders of the last month, newest first. Cached per request, so the layout (badge) and the page share one query. */
export const getMonthOrders = cache(async () => {
  const now = new Date();
  return getStore().listOrders({ from: new Date(now.getTime() - HISTORY_MAX_DAYS * DAY_MS) });
});
