import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hero } from "@/hero/Hero";
import { t } from "@/i18n/t";

beforeEach(() => {
  // HeroOrchid reads these; jsdom has neither.
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Hero welcome paragraph", () => {
  it.each(["en", "ne"] as const)("renders the welcome copy below the CTAs in %s", (lang) => {
    const { container } = render(<Hero lang={lang} />);
    const welcome = t("common.heroWelcome", lang);
    expect(welcome.length).toBeGreaterThan(20);
    const p = Array.from(container.querySelectorAll("p")).find((el) => el.textContent === welcome);
    expect(p).toBeDefined();
    // Sits after the CTA row, not before it.
    const cta = container.querySelector('a[href*="/shop"]')!;
    expect(cta.compareDocumentPosition(p!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("no longer renders the plant nursery eyebrow", () => {
    const { container } = render(<Hero lang="en" />);
    expect(container.textContent).not.toContain("Plant nursery ·");
    expect(container.querySelector(".eyebrow")).toBeNull();
  });
});
