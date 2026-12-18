import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { PLANT_OPTIONS } from "@/data/types";
import { buildSearchIndex } from "@/search/index";
import { toCatalog } from "@/shop/catalog";
import { openChat } from "@/chat/chatBus";
import { initialChatState, serializeChat } from "@/chat/machine";
import { ChatWidget } from "@/chat/ChatWidget";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

const monstera = makeProduct({
  id: "p-monstera",
  slug: "monstera-deliciosa",
  name: "Monstera Deliciosa",
  localName: "मोन्स्टेरा",
  scientificName: "Monstera deliciosa",
  options: PLANT_OPTIONS.map((o, i) => ({ key: o.key, label: o.label, price: 1000 + i * 250, inStock: o.key !== "pot-big" })),
});
const products = [monstera, makeProduct({ id: "p-rose", slug: "rose", name: "Rose", localName: "गुलाफ" })];

const settings = () => ({
  ...defaultSettings(),
  whatsapp: "9801234567",
  phone: "01-5555555",
  email: "hi@example.com",
  hours: { en: "", ne: "" },
});

function mount(over: Partial<ReturnType<typeof settings>> = {}, lang: "en" | "ne" = "en") {
  return render(<ChatWidget lang={lang} settings={{ ...settings(), ...over }} catalog={toCatalog(products)} searchIndex={buildSearchIndex(products)} />);
}

const fetchMock = vi.fn();
beforeEach(() => {
  sessionStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const GREETING = "Namaste 🙏 Welcome to Plant House Manakamana Nursery! 🌿 How can we help you today?";

async function openPanel(over: Parameters<typeof mount>[0] = {}) {
  const user = userEvent.setup();
  mount(over);
  await user.click(screen.getByRole("button", { name: "Chat with us" }));
  await screen.findByRole("dialog", { name: "Chat with us" });
  await screen.findByText(GREETING, undefined, { timeout: 3000 });
  return user;
}

describe("ChatWidget", () => {
  it("shows the greeting after a typing indicator, with the five quick replies", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: "Chat with us" }));
    const dialog = await screen.findByRole("dialog", { name: "Chat with us" });
    expect(screen.queryByText(GREETING)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("status")).toHaveTextContent("Typing");
    await screen.findByText(GREETING, undefined, { timeout: 3000 });
    for (const label of ["🌱 Ask about a plant", "💰 Price & availability", "🚚 Delivery information", "📍 Nursery location & hours", "💬 Talk to us on WhatsApp"]) {
      expect(within(dialog).getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(dialog).toHaveAttribute("data-lenis-prevent");
    expect(within(dialog).getByRole("log")).toHaveAttribute("aria-live", "polite");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("delivery answers from the FAQ; price + monstera lists four prices with stock", async () => {
    const user = await openPanel();
    await user.click(screen.getByRole("button", { name: "🚚 Delivery information" }));
    expect(screen.getByText(/Delivery charges apply according to distance — we'll confirm\./)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "💰 Price & availability" }));
    await user.type(screen.getByRole("textbox"), "monstera{Enter}");
    const answer = screen.getByText(/Monstera Deliciosa — prices & availability/);
    expect(answer.textContent).toMatch(/Small pot: Rs\. 1,000 — in stock/);
    expect(answer.textContent).toMatch(/Big pot: Rs\. 1,250 — out of stock/);
    expect(answer.textContent).toMatch(/Big grow bag \(7 inch\): Rs\. 1,750/);
    expect(screen.getByRole("link", { name: "View Monstera Deliciosa" })).toHaveAttribute("href", "/plants/monstera-deliciosa");
  });

  it("openChat from a product page prefills that plant and shows its price answer", async () => {
    mount();
    act(() => openChat({ productId: "p-monstera", topic: "Monstera Deliciosa" }));
    await screen.findByRole("dialog", { name: "Chat with us" });
    await screen.findByText(/Monstera Deliciosa — prices & availability/, undefined, { timeout: 3000 });
    expect(screen.getByText(GREETING)).toBeInTheDocument();
  });

  it("asks name then phone, re-asks on an invalid phone, POSTs once with a valid one, then shows hand-off links", async () => {
    fetchMock.mockResolvedValue({ status: 201, json: async () => ({ id: "l1", waUrl: "https://wa.me/9779801234567?text=hi" }) });
    const user = await openPanel();
    await user.click(screen.getByRole("button", { name: "💬 Talk to us on WhatsApp" }));
    await user.type(screen.getByRole("textbox"), "Sita Rai{Enter}");
    await user.type(screen.getByRole("textbox"), "123{Enter}");
    expect(screen.getByText(/valid phone number/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(screen.getByRole("textbox"), "9801234567{Enter}");
    await screen.findByText(/Thanks Sita Rai, we've passed this to our team/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/leads");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ name: "Sita Rai", phone: "+9779801234567", lang: "en", hp: "" });
    expect(typeof body.elapsedMs).toBe("number");
    expect(body.transcript.length).toBeGreaterThan(3);
    expect(screen.getByRole("link", { name: "Continue on WhatsApp" })).toHaveAttribute("href", "https://wa.me/9779801234567?text=hi");
    expect(screen.getByRole("link", { name: "Call us" })).toHaveAttribute("href", "tel:015555555");
    expect(screen.getByRole("link", { name: "Email us" })).toHaveAttribute("href", "mailto:hi@example.com");
  });

  it("hides hand-off links that have no number/address, and a null waUrl", async () => {
    fetchMock.mockResolvedValue({ status: 201, json: async () => ({ id: "l1", waUrl: null }) });
    const user = await openPanel({ phone: "", email: "", whatsapp: "" });
    await user.click(screen.getByRole("button", { name: "💬 Talk to us on WhatsApp" }));
    await user.type(screen.getByRole("textbox"), "Sita{Enter}");
    await user.type(screen.getByRole("textbox"), "9801234567{Enter}");
    await screen.findByText(/we've passed this to our team/);
    expect(screen.queryByRole("link", { name: /WhatsApp|Call|Email/ })).not.toBeInTheDocument();
  });

  it("a failed POST says so and still offers the links", async () => {
    fetchMock.mockResolvedValue({ status: 429, json: async () => ({}) });
    const user = await openPanel();
    await user.click(screen.getByRole("button", { name: "💬 Talk to us on WhatsApp" }));
    await user.type(screen.getByRole("textbox"), "Sita{Enter}");
    await user.type(screen.getByRole("textbox"), "9801234567{Enter}");
    await screen.findByText(/couldn't send your details/);
    expect(screen.getByRole("link", { name: "Continue on WhatsApp" }).getAttribute("href")).toMatch(/^https:\/\/wa\.me\/9779801234567\?text=/);
    expect(screen.getByRole("link", { name: "Call us" })).toBeInTheDocument();
  });

  it("D12: minimising or closing before a phone is given sends nothing", async () => {
    const user = await openPanel();
    await user.click(screen.getByRole("button", { name: "💬 Talk to us on WhatsApp" }));
    await user.type(screen.getByRole("textbox"), "Sita{Enter}");
    await user.click(screen.getByRole("button", { name: "Minimise chat" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Escape minimises and focus returns to the launcher", async () => {
    const user = await openPanel();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chat with us" })).toHaveFocus();
  });

  it("keeps the conversation in sessionStorage (mff-chat) across a remount", async () => {
    const user = await openPanel();
    await user.click(screen.getByRole("button", { name: "🚚 Delivery information" }));
    const stored = JSON.parse(sessionStorage.getItem("mff-chat")!);
    expect(stored.v).toBe(1);
    expect(stored.open).toBe(true);
    cleanup();
    mount();
    await screen.findByRole("dialog", { name: "Chat with us" });
    expect(await screen.findByText(GREETING)).toBeInTheDocument();
    expect(screen.getByText(/according to distance/)).toBeInTheDocument();
  });

  it("starts fresh when the stored chat is corrupt", async () => {
    sessionStorage.setItem("mff-chat", "{broken");
    await openPanel();
  });

  it("a hung lead request times out into the failure state with hand-off links", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const user = await openPanel();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await user.click(screen.getByRole("button", { name: "💬 Talk to us on WhatsApp" }));
      await user.type(screen.getByRole("textbox"), "Sita{Enter}");
      await user.type(screen.getByRole("textbox"), "9801234567{Enter}");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(/couldn't send/)).not.toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(12_500);
      });
      expect(screen.getByText(/couldn't send your details/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Call us" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a restored sending state resends once; restoring again does not resend", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const lead = { name: "Sita", phone: "+9779801234567", topic: "Talk to us on WhatsApp", question: "", transcript: [{ role: "bot", text: GREETING }], lang: "en" };
    const state = {
      ...initialChatState,
      step: "sending" as const,
      messages: [{ id: 1, role: "bot" as const, text: GREETING }],
      seq: 1,
      name: "Sita",
      phone: lead.phone,
      lead,
      leadAttempts: 1,
      openedAt: Date.now() - 20_000,
    };
    sessionStorage.setItem("mff-chat", serializeChat({ open: true, state: state as never }));
    mount();
    await screen.findByRole("dialog", { name: "Chat with us" });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(sessionStorage.getItem("mff-chat")!).state.leadAttempts).toBe(2);
    cleanup();
    mount();
    await screen.findByText(/couldn't send your details/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
