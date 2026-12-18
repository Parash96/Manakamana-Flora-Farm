import { describe, expect, it } from "vitest";
import { captureRequested, heroMode, isSoftwareRenderer, type HeroCapabilities } from "@/hero/capabilities";

const good: HeroCapabilities = {
  reducedMotion: false,
  webgl: true,
  softwareGL: false,
  coarse: false,
  narrow: false,
  lowCores: false,
};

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

  it("keeps 3d on a narrow screen (lighter scene), but not on a low-power narrow phone", () => {
    expect(heroMode({ ...good, narrow: true })).toBe("3d");
    expect(heroMode({ ...good, narrow: true, coarse: true })).toBe("3d");
    expect(heroMode({ ...good, narrow: true, coarse: true, lowCores: true })).toBe("static");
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
