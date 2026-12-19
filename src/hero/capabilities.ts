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
  /** Viewport narrower than 768px (informational: the scene lightens itself, 3D is still allowed). */
  narrow: boolean;
  /** navigator.hardwareConcurrency ≤ 4. */
  lowCores: boolean;
};

export type HeroMode = "static" | "3d";

/**
 * 3D unless motion is reduced, WebGL is missing or software-only, or the device looks low-power
 * (coarse pointer plus few cores). Narrow screens do get 3D; the scene uses a lighter budget there
 * (see `narrow`), so a capable phone shows the rotating orchid too.
 */
export function heroMode(c: HeroCapabilities): HeroMode {
  if (c.reducedMotion || !c.webgl || c.softwareGL) return "static";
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
function probeWebGL(): { webgl: boolean; softwareGL: boolean } {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl2") as WebGL2RenderingContext | null) ??
      (canvas.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return { webgl: false, softwareGL: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? "",
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { webgl: true, softwareGL: isSoftwareRenderer(renderer) };
  } catch {
    return { webgl: false, softwareGL: false };
  }
}

/**
 * Browser only. Cheap media checks run first; the WebGL probe runs only when they all pass, so a
 * phone or a reduced-motion visitor never pays for a context.
 */
export function detectHeroCapabilities(): HeroCapabilities {
  const base = {
    reducedMotion: typeof window.matchMedia !== "function" || mq("(prefers-reduced-motion: reduce)"),
    coarse: mq("(pointer: coarse)"),
    narrow: window.innerWidth < 768,
    lowCores: (navigator.hardwareConcurrency || 2) <= 4,
  };
  if (base.reducedMotion || (base.coarse && base.lowCores)) {
    return { ...base, webgl: false, softwareGL: false };
  }
  return { ...base, ...probeWebGL() };
}
