/**
 * Decides whether the home hero may run the WebGL scene or must stay on the static still.
 * `heroMode` is pure (tested); `detectHeroCapabilities` gathers its inputs in the browser.
 *
 * Lesson from the Agritech site: software-only WebGL (SwiftShader, llvmpipe, Microsoft Basic
 * Render Driver) froze the page for ~3 s, so a CPU renderer never gets the scene.
 */

export type HeroCapabilities = {
  /** prefers-reduced-motion: reduce */
  reducedMotion: boolean;
  /** A WebGL2 or WebGL1 context can be created. */
  webgl: boolean;
  /** The context is a CPU (software) rasteriser. */
  softwareGL: boolean;
  /** (pointer: coarse) — touch-first device. */
  coarse: boolean;
  /** Viewport narrower than 768px. */
  narrow: boolean;
  /** navigator.hardwareConcurrency ≤ 4. */
  lowCores: boolean;
  /** navigator.deviceMemory in GB (Chromium only, rounded down to a power of two); undefined in Safari and Firefox. */
  deviceMemory?: number;
  /** Apple touch WebKit: every iPhone browser (all iOS browsers are WebKit) and iPadOS. */
  appleTouch: boolean;
  /** A WebGL2 context can be created (iOS 15+). Read from the same probe as `webgl`. */
  webgl2: boolean;
  /** navigator.connection.saveData, or (prefers-reduced-data: reduce). Safari has neither, so it is a no-op there. */
  saveData: boolean;
};

/** "3d" = full-bleed scene (wide screens); "3d-box" = the scene inside the phone's 4:5 box. */
export type HeroMode = "static" | "3d" | "3d-box";

/** Minimum deviceMemory (GB) for a phone to run the live box. Chrome reports a 6 GB phone as 4 and a 2-3 GB phone as 2. */
export const PHONE_MIN_MEMORY_GB = 4;

/**
 * Phone gate, the cheap half (no WebGL needed), after reduced motion and Save-Data:
 * - deviceMemory defined (Chromium/Android): >= 4 GB. Cores are not used: cheap Androids are octa-core.
 * - undefined and Apple touch WebKit: allowed here, the WebGL2 check follows (iOS 15+). WebKit
 *   caps hardwareConcurrency on iOS at 2 and has no deviceMemory, so neither can be read there;
 *   weaker iPhones are caught at runtime by the PerformanceMonitor fallback.
 * - anything else (e.g. Firefox Android): never.
 */
export function phoneCheapGate(c: Pick<HeroCapabilities, "reducedMotion" | "saveData" | "deviceMemory" | "appleTouch">): boolean {
  if (c.reducedMotion || c.saveData) return false;
  if (c.deviceMemory !== undefined) return c.deviceMemory >= PHONE_MIN_MEMORY_GB;
  return c.appleTouch;
}

/** 3D only when every condition is favourable; a coarse pointer plus few cores means a low-power phone/tablet. */
export function heroMode(c: HeroCapabilities): HeroMode {
  if (c.reducedMotion) return "static";
  if (c.narrow) {
    if (!phoneCheapGate(c) || !c.webgl || c.softwareGL) return "static";
    if (c.deviceMemory === undefined && !c.webgl2) return "static";
    return "3d-box";
  }
  if (!c.webgl || c.softwareGL) return "static";
  if (c.coarse && c.lowCores) return "static";
  return "3d";
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|software|basic render/i;

/** True for a CPU WebGL renderer string (SwiftShader, llvmpipe, "Microsoft Basic Render Driver"…). */
export function isSoftwareRenderer(renderer: string): boolean {
  return SOFTWARE_RENDERER.test(renderer);
}

/**
 * Still-capture mode (`?still`) for scripts/dev/hero-still.mjs. Honoured only in a build made with
 * NEXT_PUBLIC_HERO_CAPTURE=1, so in production a `?still` URL can never bypass heroMode().
 */
export function captureRequested(search: string, flag: string | undefined): boolean {
  return flag === "1" && new URLSearchParams(search).has("still");
}

function mq(query: string): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

/** Creates a throwaway context to read the renderer string, then releases it. */
function probeWebGL(): { webgl: boolean; softwareGL: boolean; webgl2: boolean } {
  try {
    const canvas = document.createElement("canvas");
    const gl2 = canvas.getContext("webgl2") as WebGL2RenderingContext | null;
    const gl = gl2 ?? (canvas.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return { webgl: false, softwareGL: false, webgl2: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? "",
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { webgl: true, softwareGL: isSoftwareRenderer(renderer), webgl2: !!gl2 };
  } catch {
    return { webgl: false, softwareGL: false, webgl2: false };
  }
}

/**
 * Browser only. Cheap media checks run first; the WebGL probe runs only when they all pass, so a
 * phone or a reduced-motion visitor never pays for a context. The probe context is released
 * (loseContext) before the scene creates its own.
 */
export function detectHeroCapabilities(): HeroCapabilities {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const base = {
    reducedMotion: typeof window.matchMedia !== "function" || mq("(prefers-reduced-motion: reduce)"),
    coarse: mq("(pointer: coarse)"),
    narrow: window.innerWidth < 768,
    lowCores: (navigator.hardwareConcurrency || 2) <= 4,
    deviceMemory: typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined,
    appleTouch: navigator.vendor === "Apple Computer, Inc." && navigator.maxTouchPoints > 1,
    saveData: nav.connection?.saveData === true || mq("(prefers-reduced-data: reduce)"),
  };
  const none = { webgl: false, softwareGL: false, webgl2: false };
  if (base.reducedMotion) return { ...base, ...none };
  if (base.narrow) return phoneCheapGate(base) ? { ...base, ...probeWebGL() } : { ...base, ...none };
  if (base.coarse && base.lowCores) return { ...base, ...none };
  return { ...base, ...probeWebGL() };
}
