// Server-safe (LazyMap is a client module, so server components cannot call its exports).
/** Google Maps search URL for a free-text place query (opens the full map in a new tab). */
export function mapSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
