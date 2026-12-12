const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;

/** YYYYMMDD of the given instant in Nepal time (UTC+5:45). */
export function nepalDateKey(date: Date): string {
  const d = new Date(date.getTime() + NEPAL_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

/** MFF-YYYYMMDD-NNNN */
export function orderIdFor(date: Date, seq: number): string {
  return `MFF-${nepalDateKey(date)}-${String(seq).padStart(4, "0")}`;
}
