/**
 * First-visit preloader (spec §13a.2): a translucent overlay over the already painted page in
 * which a seed splits and a sprout uncurls (pure SVG + CSS, ≤ 1.6 s), then it fades away.
 *
 * - It shows only when the inline head script (PRELOADER_SCRIPT) marks <html data-preload>,
 *   i.e. the first page view of the session (sessionStorage "mff-preloaded"), never under
 *   reduced motion and never without JavaScript.
 * - It never hides page content: no visibility/display changes on anything but itself, and it
 *   ignores the pointer, so the page is usable underneath.
 */
export const PRELOADER_SCRIPT = `try{var d=document.documentElement;if(!sessionStorage.getItem("mff-preloaded")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){d.setAttribute("data-preload","1");sessionStorage.setItem("mff-preloaded","1");setTimeout(function(){d.removeAttribute("data-preload")},1700)}}catch(e){}`;

export function Preloader() {
  return (
    <div className="mff-preloader" aria-hidden="true">
      <svg viewBox="0 0 120 140" width="120" height="140" className="mff-pre-svg">
        <ellipse cx="60" cy="128" rx="34" ry="3.5" className="mff-pre-soil" />
        <path className="mff-pre-stem" d="M60 112 C60 92 58 78 61 64 C63 54 60 46 54 42" />
        <path className="mff-pre-leaf mff-pre-leaf-l" d="M59 74 C46 74 36 66 33 54 C46 52 56 60 59 74 Z" />
        <path className="mff-pre-leaf mff-pre-leaf-r" d="M61 64 C72 60 82 50 84 38 C71 38 62 48 61 64 Z" />
        <g className="mff-pre-seed">
          <path className="mff-pre-half mff-pre-half-l" d="M60 98 C50 98 44 106 46 114 C48 120 54 122 60 122 Z" />
          <path className="mff-pre-half mff-pre-half-r" d="M60 98 C70 98 76 106 74 114 C72 120 66 122 60 122 Z" />
        </g>
      </svg>
    </div>
  );
}
