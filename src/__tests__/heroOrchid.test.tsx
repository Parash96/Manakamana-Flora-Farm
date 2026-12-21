import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeroOrchid } from "@/hero/HeroOrchid";

type IOCallback = (entries: Array<{ isIntersecting: boolean }>) => void;
let ioCallback: IOCallback | null = null;
let play: ReturnType<typeof vi.spyOn>;
let pause: ReturnType<typeof vi.spyOn>;
let visible = true;

function setConnection(c: Record<string, unknown> | undefined) {
  Object.defineProperty(navigator, "connection", { value: c, configurable: true });
}
function mockMatchMedia(reduced: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: reduced && q.includes("prefers-reduced-motion"),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  visible = true;
  ioCallback = null;
  mockMatchMedia(false);
  setConnection(undefined);
  // jsdom has no layout: offsetParent is null, which our island reads as "wrapper is display:none".
  Object.defineProperty(HTMLElement.prototype, "offsetParent", { get: () => (visible ? document.body : null), configurable: true });
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: IOCallback) {
        ioCallback = cb;
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "offsetParent");
  Reflect.deleteProperty(navigator, "connection");
});

const video = (c: HTMLElement) => c.querySelector("video") as HTMLVideoElement | null;
const mounted = (c: HTMLElement) => waitFor(() => expect(video(c)).not.toBeNull());

describe("HeroOrchid", () => {
  it("renders the high-priority poster for the size, and a pixel source for the other breakpoint", () => {
    const { container } = render(<HeroOrchid size="1200" />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("/hero/orchid-poster-1200.webp");
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("fetchpriority")).toBe("high");
    expect(container.querySelector("picture source")!.getAttribute("media")).toBe("(max-width: 1279px)");
    expect(container.querySelector("picture source")!.getAttribute("srcset")).toMatch(/^data:image\/gif/);
    const phone = render(<HeroOrchid size="600" />).container;
    expect(phone.querySelector("img")!.getAttribute("src")).toBe("/hero/orchid-poster-600.webp");
    expect(phone.querySelector("picture source")!.getAttribute("media")).toBe("(min-width: 1280px)");
  });

  it("adds a muted looping inline video, webm (vp9) before mp4, after load + idle", async () => {
    const { container } = render(<HeroOrchid size="1200" />);
    expect(video(container)).toBeNull(); // never in the first paint
    await mounted(container);
    const v = video(container)!;
    expect(v.muted).toBe(true);
    expect(v.defaultMuted).toBe(true);
    expect(v.playsInline).toBe(true);
    expect(v.loop).toBe(true);
    expect(v.hasAttribute("controls")).toBe(false);
    expect(v.getAttribute("aria-hidden")).toBe("true");
    expect(v.getAttribute("poster")).toBe("/hero/orchid-poster-1200.webp");
    const sources = [...v.querySelectorAll("source")];
    expect(sources[0].getAttribute("type")).toMatch(/^video\/webm; codecs="vp9"/);
    expect(sources[0].getAttribute("src")).toBe("/hero/orchid-1200.webm");
    expect(sources[1].getAttribute("type")).toMatch(/^video\/mp4/);
    expect(sources[1].getAttribute("src")).toBe("/hero/orchid-1200.mp4");
    expect(play).toHaveBeenCalled(); // we call play() ourselves, not autoPlay alone
  });

  it("uses preload=metadata on phones, auto on desktop", async () => {
    const a = render(<HeroOrchid size="600" />).container;
    await mounted(a);
    expect(video(a)!.getAttribute("preload")).toBe("metadata");
    const b = render(<HeroOrchid size="1200" />).container;
    await mounted(b);
    expect(video(b)!.getAttribute("preload")).toBe("auto");
  });

  it("does not add the video when its wrapper is display:none", async () => {
    visible = false;
    const { container } = render(<HeroOrchid size="1200" />);
    await new Promise((r) => setTimeout(r, 400));
    expect(video(container)).toBeNull();
  });

  it("reduced motion: poster only", async () => {
    mockMatchMedia(true);
    const { container } = render(<HeroOrchid size="1200" />);
    await new Promise((r) => setTimeout(r, 400));
    expect(video(container)).toBeNull();
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("Save-Data: poster only", async () => {
    setConnection({ saveData: true });
    const { container } = render(<HeroOrchid size="1200" />);
    await new Promise((r) => setTimeout(r, 400));
    expect(video(container)).toBeNull();
  });

  it("phones on a 2g connection: poster only; desktop is unaffected", async () => {
    setConnection({ effectiveType: "slow-2g" });
    const phone = render(<HeroOrchid size="600" />).container;
    await new Promise((r) => setTimeout(r, 400));
    expect(video(phone)).toBeNull();
    const desk = render(<HeroOrchid size="1200" />).container;
    await mounted(desk);
  });

  it("a rejected play() keeps the poster: video hidden, no throw", async () => {
    play.mockRejectedValue(new DOMException("blocked", "NotAllowedError"));
    const { container } = render(<HeroOrchid size="600" />);
    await mounted(container);
    await waitFor(() => expect(video(container)!.hasAttribute("data-failed")).toBe(true));
    expect(video(container)!.style.opacity).toBe("0");
  });

  it("a video error removes the video", async () => {
    const { container } = render(<HeroOrchid size="1200" />);
    await mounted(container);
    act(() => {
      video(container)!.querySelector("source:last-of-type")!.dispatchEvent(new Event("error"));
    });
    expect(video(container)).toBeNull();
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("a skipped first source (webm unsupported) does not remove the video; the mp4 can still play", async () => {
    const { container } = render(<HeroOrchid size="1200" />);
    await mounted(container);
    act(() => {
      video(container)!.querySelector("source:first-of-type")!.dispatchEvent(new Event("error"));
    });
    expect(video(container)).not.toBeNull();
  });

  it("fades in only after `playing`", async () => {
    const { container } = render(<HeroOrchid size="1200" />);
    await mounted(container);
    expect(video(container)!.style.opacity).toBe("0");
    act(() => {
      video(container)!.dispatchEvent(new Event("playing"));
    });
    expect(video(container)!.style.opacity).toBe("1");
  });

  it("pauses off-screen and when the tab is hidden, resumes when visible again", async () => {
    const { container } = render(<HeroOrchid size="1200" />);
    await mounted(container);
    const v = video(container)!;
    Object.defineProperty(v, "paused", { value: false, configurable: true });
    act(() => ioCallback!([{ isIntersecting: false }]));
    expect(pause).toHaveBeenCalledTimes(1);
    Object.defineProperty(v, "paused", { value: true, configurable: true });
    play.mockClear();
    act(() => ioCallback!([{ isIntersecting: true }]));
    expect(play).toHaveBeenCalledTimes(1);

    Object.defineProperty(v, "paused", { value: false, configurable: true });
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(pause).toHaveBeenCalledTimes(2);
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("does not retry play() on visible once it failed", async () => {
    play.mockRejectedValue(new DOMException("blocked", "NotAllowedError"));
    const { container } = render(<HeroOrchid size="600" />);
    await mounted(container);
    await waitFor(() => expect(video(container)!.hasAttribute("data-failed")).toBe(true));
    play.mockClear();
    act(() => ioCallback!([{ isIntersecting: true }]));
    expect(play).not.toHaveBeenCalled();
  });
});
