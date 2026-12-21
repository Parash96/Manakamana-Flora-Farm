import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCardProduct } from "@/shop/cardProduct";
import { ShopProviders } from "@/components/ShopProviders";
import { toCatalog } from "@/shop/catalog";
import type { Lang } from "@/i18n/t";
import { ForYou } from "@/components/home/ForYou";

const a = makeProduct({ id: "a", slug: "a", name: "Alpha" });
const b = makeProduct({ id: "b", slug: "b", name: "Beta" });
const payload = { pickedForYou: [toCardProduct(a)], buyAgain: [toCardProduct(b)] };

function mount(lang: Lang = "en") {
  return render(
    <ShopProviders lang={lang} catalog={toCatalog([a, b])}>
      <ForYou lang={lang} />
    </ShopProviders>,
  );
}
const clear = () => (document.cookie = "mff_acct=;max-age=0;path=/");
let fetchMock: ReturnType<typeof vi.fn>;
const below = (top: number) => vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON() {} });
beforeEach(() => {
  clear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ForYou", () => {
  it("never calls fetch without the hint cookie", async () => {
    mount();
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("region")).toBeNull();
  });
  it("renders nothing on 204, 401 and network errors", async () => {
    document.cookie = "mff_acct=1; path=/";
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { container, unmount } = mount();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: "same-origin", cache: "no-store" });
    expect(container.querySelector("section")).toBeNull();
    unmount();
    fetchMock.mockResolvedValueOnce(new Response("no", { status: 401 }));
    const m2 = mount();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(m2.container.querySelector("section")).toBeNull();
    m2.unmount();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const m3 = mount();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(m3.container.querySelector("section")).toBeNull();
  });
  it("renders both rows (EN) while the spot is still below the viewport", async () => {
    document.cookie = "mff_acct=1; path=/";
    below(5000);
    fetchMock.mockResolvedValue(Response.json(payload));
    mount();
    expect(await screen.findByRole("heading", { name: "Picked for you" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Buy again" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Buy again" })).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });
  it("renders Nepali headings", async () => {
    document.cookie = "mff_acct=1; path=/";
    below(5000);
    fetchMock.mockResolvedValue(Response.json(payload));
    mount("ne");
    expect(await screen.findByRole("heading", { name: "तपाईंका लागि छानिएका" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "फेरि किन्नुहोस्" })).toBeInTheDocument();
  });
  it("hides an empty row on its own", async () => {
    document.cookie = "mff_acct=1; path=/";
    below(5000);
    fetchMock.mockResolvedValue(Response.json({ pickedForYou: [], buyAgain: payload.buyAgain }));
    mount();
    expect(await screen.findByRole("heading", { name: "Buy again" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Picked for you" })).toBeNull();
  });
  it("renders nothing when the visitor has already scrolled to or past this spot", async () => {
    document.cookie = "mff_acct=1; path=/";
    below(100);
    fetchMock.mockResolvedValue(Response.json(payload));
    const { container } = mount();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector("section")).toBeNull();
  });
});
