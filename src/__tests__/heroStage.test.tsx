import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", () => ({ default: () => () => null }));

import { HeroStage } from "@/hero/HeroStage";

afterEach(() => {
  window.history.replaceState(null, "", "/");
  vi.unstubAllEnvs();
});

describe("HeroStage", () => {
  it("ignores ?still=1 without the capture build flag and follows heroMode", async () => {
    vi.stubEnv("NEXT_PUBLIC_HERO_CAPTURE", "");
    window.history.replaceState(null, "", "/?still=1");
    const { container } = render(<HeroStage className="stage" />);
    // jsdom has no matchMedia/WebGL, so heroMode says static; never the capture overlay.
    await waitFor(() => expect(container.querySelector("[data-hero-mode]")).toHaveAttribute("data-hero-mode", "static"));
    expect(document.querySelector('[data-hero-mode="still"]')).toBeNull();
  });

  it("ignores ?still=box without the capture build flag", async () => {
    vi.stubEnv("NEXT_PUBLIC_HERO_CAPTURE", "");
    window.history.replaceState(null, "", "/?still=box");
    const { container } = render(<HeroStage className="stage" />);
    await waitFor(() => expect(container.querySelector("[data-hero-mode]")).toHaveAttribute("data-hero-mode", "static"));
    expect(document.querySelector('[data-hero-mode="still"]')).toBeNull();
  });
});
