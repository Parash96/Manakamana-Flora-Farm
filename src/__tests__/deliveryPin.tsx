import { screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { vi } from "vitest";

/** Stand-in for the Leaflet map in jsdom: one button that "drops" a pin inside Pokhara. */
export function FakeMap({ onPick }: { onPick: (p: { lat: number; lng: number }) => void }) {
  return (
    <button type="button" onClick={() => onPick({ lat: 28.2096, lng: 83.9856 })}>
      drop-test-pin
    </button>
  );
}

export const QUOTE = { vehicle: "bike", reason: "Bike", distanceKm: 4.2, fee: 155, routed: true };

/**
 * Opens the map, drops a pin and waits for the quote. Calls to /api/delivery/quote are answered here; every other
 * request goes to the fetch the test already stubbed.
 */
export async function dropPin(user: ReturnType<typeof userEvent.setup>, quote: Record<string, unknown> = QUOTE) {
  const inner = globalThis.fetch;
  vi.stubGlobal("fetch", (url: RequestInfo | URL, init?: RequestInit) =>
    String(url).includes("/api/delivery/quote")
      ? Promise.resolve(new Response(JSON.stringify(quote), { status: 200, headers: { "content-type": "application/json" } }))
      : inner(url, init),
  );
  await user.click(screen.getByRole("button", { name: /set delivery location/i }));
  await user.click(await screen.findByRole("button", { name: "drop-test-pin" }));
  await screen.findByText(/^By (Bike|Car)/, undefined, { timeout: 3000 });
}
