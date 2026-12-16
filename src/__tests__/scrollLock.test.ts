import { describe, expect, it } from "vitest";
import { lockScroll, unlockScroll } from "@/motion/scrollLock";

describe("scrollLock", () => {
  it("is ref-counted across nested locks", () => {
    const root = document.documentElement;
    lockScroll();
    lockScroll();
    expect(root.classList.contains("mff-lock")).toBe(true);
    unlockScroll();
    expect(root.classList.contains("mff-lock")).toBe(true);
    unlockScroll();
    expect(root.classList.contains("mff-lock")).toBe(false);
    unlockScroll();
    lockScroll();
    expect(root.classList.contains("mff-lock")).toBe(true);
    unlockScroll();
    expect(root.classList.contains("mff-lock")).toBe(false);
    expect(document.body.style.paddingRight).toBe("");
  });
});
