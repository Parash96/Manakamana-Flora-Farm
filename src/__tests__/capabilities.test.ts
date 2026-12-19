import { describe, expect, it } from "vitest";
import { captureRequested, heroMode, isSoftwareRenderer, type HeroCapabilities } from "@/hero/capabilities";

const good: HeroCapabilities = {
  reducedMotion: false,
  webgl: true,
  softwareGL: false,
  coarse: false,
  narrow: false,
  lowCores: false,
  appleTouch: false,
  webgl2: true,
  saveData: false,
};

const phone: HeroCapabilities = { ...good, narrow: true, coarse: true, lowCores: true, deviceMemory: 4 };

describe("heroMode", () => {
  it("is 3d only when every condition is favourable", () => {
    expect(heroMode(good)).toBe("3d");
  });

  it.each<[string, Partial<HeroCapabilities>]>([
    ["reduced motion", { reducedMotion: true }],
    ["no WebGL", { webgl: false }],
    ["software WebGL (SwiftShader)", { softwareGL: true }],
    ["coarse pointer + ≤ 4 cores", { coarse: true, lowCores: true }],
  ])("is static under %s", (_, over) => {
    expect(heroMode({ ...good, ...over })).toBe("static");
  });

  it("keeps 3d for a coarse pointer with enough cores, or few cores with a mouse", () => {
    expect(heroMode({ ...good, coarse: true })).toBe("3d");
    expect(heroMode({ ...good, lowCores: true })).toBe("3d");
  });
});

describe("heroMode on phones (narrow)", () => {
  it.each<[string, Partial<HeroCapabilities>, string]>([
    ["Android deviceMemory 4 (S9+)", { deviceMemory: 4 }, "3d-box"],
    ["Android deviceMemory 8 (Pixel 7)", { deviceMemory: 8 }, "3d-box"],
    ["Android deviceMemory 2 with 8 cores", { deviceMemory: 2, lowCores: false }, "static"],
    ["iPhone: 2 cores, no deviceMemory, WebGL2", { deviceMemory: undefined, appleTouch: true }, "3d-box"],
    ["Apple without WebGL2", { deviceMemory: undefined, appleTouch: true, webgl2: false }, "static"],
    ["non-Apple, no deviceMemory (Firefox Android)", { deviceMemory: undefined, appleTouch: false }, "static"],
    ["Save-Data", { saveData: true }, "static"],
    ["Save-Data on iPhone", { deviceMemory: undefined, appleTouch: true, saveData: true }, "static"],
    ["reduced motion", { reducedMotion: true }, "static"],
    ["no WebGL", { webgl: false }, "static"],
    ["software WebGL", { softwareGL: true }, "static"],
  ])("%s -> %s", (_, over, want) => {
    expect(heroMode({ ...phone, ...over })).toBe(want);
  });

  it("never returns the full-bleed mode on a phone, and ignores Save-Data on wide screens", () => {
    expect(heroMode({ ...phone, deviceMemory: 16 })).not.toBe("3d");
    expect(heroMode({ ...good, saveData: true })).toBe("3d");
  });
});

describe("isSoftwareRenderer", () => {
  it.each([
    "Google SwiftShader",
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "Microsoft Basic Render Driver",
    "Software Rasterizer",
  ])("flags %s", (r) => {
    expect(isSoftwareRenderer(r)).toBe(true);
  });

  it.each(["ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", "Adreno (TM) 640", "Mali-G78", ""])(
    "accepts %s",
    (r) => {
      expect(isSoftwareRenderer(r)).toBe(false);
    },
  );
});

describe("still capture mode", () => {
  it("is honoured only when the capture build flag is set", () => {
    expect(captureRequested("?still=1", undefined)).toBe(false);
    expect(captureRequested("?still=1", "")).toBe(false);
    expect(captureRequested("?still=1", "1")).toBe(true);
    expect(captureRequested("", "1")).toBe(false);
  });
});
