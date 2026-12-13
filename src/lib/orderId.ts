const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;

/** YYYYMMDD of the given instant in Nepal time (UTC+5:45). */
export function nepalDateKey(date: Date): string {
  const d = new Date(date.getTime() + NEPAL_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days since 1970-01-01 in Nepal time: goes up by one at every Nepal midnight. */
export function nepalDayNumber(date: Date): number {
  return Math.floor((date.getTime() + NEPAL_OFFSET_MS) / DAY_MS);
}

/** The next Nepal midnight (00:00 UTC+5:45) after `date`. */
export function nextNepalMidnight(date: Date): Date {
  return new Date((nepalDayNumber(date) + 1) * DAY_MS - NEPAL_OFFSET_MS);
}

/** MFF-YYYYMMDD-NNNN */
export function orderIdFor(date: Date, seq: number): string {
  return `MFF-${nepalDateKey(date)}-${String(seq).padStart(4, "0")}`;
}
