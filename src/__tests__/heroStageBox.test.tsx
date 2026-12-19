import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

type SceneProps = { framing?: string; parallax?: boolean; onContextLost?: () => void; onFallback?: () => void };
const sceneProps: { current: SceneProps | null } = { current: null };

vi.mock("next/dynamic", () => ({
  default: () =>
    function FakeScene(props: SceneProps) {
      sceneProps.current = props;
      return <canvas data-testid="scene" />;
    },
}));
const mode = vi.hoisted(() => ({ value: "3d-box" as string }));
vi.mock("@/hero/capabilities", async (orig) => ({
  ...(await orig<typeof import("@/hero/capabilities")>()),
  detectHeroCapabilities: () => ({}),
  heroMode: () => mode.value,
}));

import { HeroStage } from "@/hero/HeroStage";

function renderWithBox(withBox = true) {
  return render(
    <div>
      {withBox ? <div data-hero-box data-testid="box" /> : null}
      <HeroStage className="wide" />
    </div>,
  );
}

afterEach(() => {
  mode.value = "3d-box";
  sceneProps.current = null;
});

describe("HeroStage in 3d-box mode", () => {
  it("portals one scene into the phone box with box framing and no parallax", async () => {
    const { getByTestId } = renderWithBox();
    await waitFor(() => expect(getByTestId("box").querySelector("canvas")).not.toBeNull());
    expect(document.querySelectorAll("canvas")).toHaveLength(1);
    expect(getByTestId("box").querySelector("[data-hero-mode]")).toHaveAttribute("data-hero-mode", "3d-box");
    expect(sceneProps.current).toMatchObject({ framing: "box", parallax: false });
  });

  it("falls back to static, with no canvas, when the context is lost", async () => {
    const { getByTestId } = renderWithBox();
    await waitFor(() => expect(getByTestId("box").querySelector("canvas")).not.toBeNull());
    act(() => sceneProps.current?.onContextLost?.());
    await waitFor(() => expect(document.querySelectorAll("canvas")).toHaveLength(0));
    expect(document.querySelector("[data-hero-mode]")).toHaveAttribute("data-hero-mode", "static");
    expect(getByTestId("box").children).toHaveLength(0);
  });

  it("falls back to static when the performance monitor gives up", async () => {
    const { getByTestId } = renderWithBox();
    await waitFor(() => expect(getByTestId("box").querySelector("canvas")).not.toBeNull());
    act(() => sceneProps.current?.onFallback?.());
    await waitFor(() => expect(document.querySelectorAll("canvas")).toHaveLength(0));
  });

  it("goes static when the page has no box", async () => {
    renderWithBox(false);
    await waitFor(() => expect(document.querySelector("[data-hero-mode]")).toHaveAttribute("data-hero-mode", "static"));
    expect(document.querySelectorAll("canvas")).toHaveLength(0);
  });

  it("keeps the full-bleed stage in 3d mode", async () => {
    mode.value = "3d";
    renderWithBox();
    await waitFor(() => expect(document.querySelectorAll("canvas")).toHaveLength(1));
    expect(document.querySelector("[data-hero-box]")?.children).toHaveLength(0);
    expect(sceneProps.current).toMatchObject({ framing: "default", parallax: true });
  });
});
