import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { PLANT_OPTIONS } from "@/data/types";

vi.mock("@/app/admin/actions", () => ({
  saveProduct: vi.fn(),
  deleteProduct: vi.fn(),
  sessionActive: vi.fn(async () => true),
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push, replace: vi.fn() }),
  usePathname: () => "/admin/products/p1",
}));
vi.mock("@/app/admin/_components/ImageManager", () => ({ ImageManager: () => null }));

import { rowsFromOptions } from "@/app/admin/_components/SizesEditor";
import * as actions from "@/app/admin/actions";
import { ProductForm } from "@/app/admin/_components/ProductForm";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(actions.saveProduct).mockResolvedValue({ ok: true, id: "p1", slug: "rose", keys: [] });
});

const sent = () => vi.mocked(actions.saveProduct).mock.calls[0][0];
const save = () => userEvent.click(screen.getByRole("button", { name: "Save product" }));

describe("sizes editor in the product form", () => {
  it("loaded rows get the same ids every time (server and browser must agree on DOM ids)", () => {
    const o = makeProduct().options;
    expect(rowsFromOptions(o, true).map((r) => r.rowId)).toEqual(rowsFromOptions(o, true).map((r) => r.rowId));
  });

  it("shows every size with names, price and stock, in order", () => {
    render(<ProductForm product={makeProduct()} isNew={false} />);
    expect(screen.getByLabelText("Size 1 name (English)")).toHaveValue("Small pot");
    expect(screen.getByLabelText("Size 1 name (Nepali)")).toHaveValue("सानो गमला");
    expect(screen.getByLabelText("Size 4 price (Rs.)")).toHaveValue("100");
    expect(screen.getByRole("switch", { name: "Size 2 in stock" })).toBeChecked();
  });

  it("an existing row keeps its key when renamed; the key is not sent for a new row", async () => {
    render(<ProductForm product={makeProduct()} isNew={false} />);
    await userEvent.clear(screen.getByLabelText("Size 1 name (English)"));
    await userEvent.type(screen.getByLabelText("Size 1 name (English)"), "Tiny pot");
    await userEvent.click(screen.getByRole("button", { name: "Add a size" }));
    await userEvent.type(screen.getByLabelText("Size 5 name (English)"), "Jumbo");
    await userEvent.type(screen.getByLabelText("Size 5 price (Rs.)"), "900");
    await save();
    await waitFor(() => expect(actions.saveProduct).toHaveBeenCalled());
    const o = sent().options;
    expect(o).toHaveLength(5);
    expect(o[0]).toMatchObject({ key: "pot-small", label: { en: "Tiny pot", ne: "सानो गमला" } });
    expect(o[4]).toEqual({ label: { en: "Jumbo", ne: "" }, price: 900, inStock: true });
    expect("key" in o[4]).toBe(false);
  });

  it("removes a size, but never the last one", async () => {
    render(<ProductForm product={makeProduct({ options: makeProduct().options.slice(0, 2) })} isNew={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove size 1" }));
    expect(screen.getByLabelText("Size 1 name (English)")).toHaveValue("Big pot");
    expect(screen.getByRole("button", { name: "Remove size 1" })).toBeDisabled();
  });

  it("moves sizes up and down; the saved order is the shop order", async () => {
    render(<ProductForm product={makeProduct()} isNew={false} />);
    expect(screen.getByRole("button", { name: "Move size 1 up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move size 4 down" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Move size 1 down" }));
    await save();
    await waitFor(() => expect(actions.saveProduct).toHaveBeenCalled());
    expect(sent().options.map((o) => o.key)).toEqual(["pot-big", "pot-small", "bag-small", "bag-big-7in"]);
  });

  it("stops adding at 8 sizes", async () => {
    render(<ProductForm product={makeProduct()} isNew={false} />);
    for (let i = 0; i < 4; i++) await userEvent.click(screen.getByRole("button", { name: "Add a size" }));
    expect(screen.getByRole("button", { name: "Add a size" })).toBeDisabled();
    expect(screen.getByLabelText("Size 8 name (English)")).toBeInTheDocument();
  });

  it("a new product starts with the four plant sizes without keys, and switching category keeps what was typed", async () => {
    const blank = makeProduct({ id: "", options: PLANT_OPTIONS.map((o) => ({ key: o.key, label: o.label, price: 0, inStock: true })) });
    render(<ProductForm product={blank} isNew />);
    await userEvent.type(screen.getByLabelText("Size 1 price (Rs.)"), "150");
    await userEvent.selectOptions(screen.getByLabelText("Category"), "supplies");
    expect(screen.getByLabelText("Size 1 price (Rs.)")).toHaveValue("150");
    expect(screen.getByLabelText("Size 4 name (English)")).toHaveValue("Big grow bag (7 inch)");
    await userEvent.type(screen.getByLabelText("Name"), "Pot");
    await save();
    await waitFor(() => expect(actions.saveProduct).toHaveBeenCalled());
    expect(sent().options.every((o) => !("key" in o))).toBe(true);
  });

  it("after saving, stored keys are attached so a second save keeps them", async () => {
    vi.mocked(actions.saveProduct).mockResolvedValue({ ok: true, id: "p1", slug: "rose", keys: ["pot-small", "pot-big", "bag-small", "bag-big-7in", "jumbo"] });
    render(<ProductForm product={makeProduct()} isNew={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Add a size" }));
    await userEvent.type(screen.getByLabelText("Size 5 name (English)"), "Jumbo");
    await userEvent.type(screen.getByLabelText("Size 5 price (Rs.)"), "900");
    await save();
    await screen.findByText("Saved. Going back to products…");
    await save();
    await waitFor(() => expect(actions.saveProduct).toHaveBeenCalledTimes(2));
    expect(vi.mocked(actions.saveProduct).mock.calls[1][0].options[4]).toMatchObject({ key: "jumbo" });
  });

  it("after saving, goes back to the products list at this plant", async () => {
    push.mockClear();
    vi.mocked(actions.saveProduct).mockResolvedValue({ ok: true, id: "p1", slug: "rose", keys: ["pot-small", "pot-big", "bag-small", "bag-big-7in"] });
    render(<ProductForm product={makeProduct()} isNew={false} />);
    await save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/products?saved=p1#p-p1"));
  });

  it("after adding a new product, offers Back to products and Add another product instead of the form", async () => {
    push.mockClear();
    vi.mocked(actions.saveProduct).mockResolvedValue({ ok: true, id: "n1", slug: "lily", keys: ["pot-small", "pot-big", "bag-small", "bag-big-7in"] });
    render(<ProductForm product={makeProduct({ id: "", name: "" })} isNew />);
    await userEvent.type(screen.getByLabelText("Name"), "Lily");
    await save();
    expect(await screen.findByText("Lily added.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Save product/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Back to products/ })).toHaveAttribute("href", "/admin/products?saved=n1#p-n1");
    await userEvent.click(screen.getByRole("button", { name: /Add another product/ }));
    expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/products\/new\?again=\d+$/));
  });
});
