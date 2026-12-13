import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/shop" }));

import { ambientAllowed, flowerCursorAllowed, ringAllowed } from "@/motion/prefs";
import { Cursor } from "@/motion/Cursor";
import { Ambient } from "@/motion/Ambient";

/** matchMedia stub answering the two queries the motion layer asks. */
function media({ reduced, fine }: { reduced: boolean; fine: boolean }) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("reduce") ? reduced : q.includes("fine") ? fine : q.includes("coarse") ? !fine : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.className = "";
});

describe("motion gating", () => {
  it("allows the flower cursor only for a fine pointer without reduced motion", () => {
    expect(flowerCursorAllowed({ fine: true, reduced: false })).toBe(true);
    expect(flowerCursorAllowed({ fine: false, reduced: false })).toBe(false); // touch
    expect(flowerCursorAllowed({ fine: true, reduced: true })).toBe(false);
  });

  it("turns the petal background and the ring off under reduced motion", () => {
    expect(ambientAllowed({ fine: false, reduced: false })).toBe(true);
    expect(ambientAllowed({ fine: true, reduced: true })).toBe(false);
    expect(ringAllowed({ fine: false, reduced: false })).toBe(true);
    expect(ringAllowed({ fine: true, reduced: true })).toBe(false);
  });

  it("treats a browser without matchMedia as reduced motion (no cursor, no petals)", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(flowerCursorAllowed()).toBe(false);
    expect(ambientAllowed()).toBe(false);
  });
});

describe("flower cursor", () => {
  it("renders the blossom (five petals) for a mouse", () => {
    media({ reduced: false, fine: true });
    const { container } = render(<Cursor />);
    const cursor = container.querySelector(".mff-cursor");
    expect(cursor).not.toBeNull();
    expect(cursor).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelectorAll(".mff-petal")).toHaveLength(5);
    expect(document.documentElement).toHaveClass("mff-has-cursor");
  });

  it("is not mounted on touch devices or under reduced motion", () => {
    media({ reduced: false, fine: false });
    expect(render(<Cursor />).container.querySelector(".mff-cursor")).toBeNull();
    media({ reduced: true, fine: true });
    expect(render(<Cursor />).container.querySelector(".mff-cursor")).toBeNull();
    expect(document.documentElement).not.toHaveClass("mff-has-cursor");
  });

  it("opens over links and hides over form fields", () => {
    media({ reduced: false, fine: true });
    const { container } = render(
      <>
        <a href="/shop">Shop</a>
        <input aria-label="Name" />
        <Cursor />
      </>,
    );
    const flower = container.querySelector<HTMLElement>(".mff-flower")!;
    act(() => {
      container.querySelector("a")!.dispatchEvent(new Event("pointerover", { bubbles: true }));
    });
    expect(flower.dataset.state).toBe("hover");
    act(() => {
      container.querySelector("input")!.dispatchEvent(new Event("pointerover", { bubbles: true }));
    });
    expect(flower.dataset.state).toBe("hidden");
  });

  it("hides over an embedded map (iframe) and comes back when the pointer returns", () => {
    media({ reduced: false, fine: true });
    const { container } = render(
      <>
        <p>Text</p>
        <iframe title="Map" />
        <Cursor />
      </>,
    );
    const flower = container.querySelector<HTMLElement>(".mff-flower")!;
    act(() => {
      container.querySelector("iframe")!.dispatchEvent(new Event("pointerover", { bubbles: true }));
    });
    expect(flower.dataset.state).toBe("hidden");
    act(() => {
      container.querySelector("p")!.dispatchEvent(new Event("pointerover", { bubbles: true }));
    });
    expect(flower.dataset.state).toBe("idle");
  });
});

describe("petal background", () => {
  it("is a decorative canvas that never takes clicks, and stays off under reduced motion", () => {
    vi.stubGlobal("matchMedia", undefined);
    const { container } = render(<Ambient />);
    const canvas = container.querySelector("canvas")!;
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas).toHaveClass("mff-ambient");
    expect(canvas.dataset.on).toBeUndefined();
  });
});
