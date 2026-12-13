import { reducedMotion } from "./prefs";

export const CART_BUMP_EVENT = "mff:cart-bump";

function bump(): void {
  window.dispatchEvent(new Event(CART_BUMP_EVENT));
}

/**
 * "Added to cart" micro-interaction: a small terracotta seed arcs from the button to the
 * visible cart target — the floating cart bar when it shows ([data-cart-target="bar"]), else
 * the header badge ([data-cart-target]) — then the target bounces. Resolves when done.
 * Under reduced motion (or without WAAPI) it only bumps the badge.
 */
export function flyToCart(from: Element | null | undefined): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const visible = (el: HTMLElement) => el.getBoundingClientRect().width > 0;
  const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-cart-target]"));
  const target = targets.find((el) => el.dataset.cartTarget === "bar" && visible(el)) ?? targets.find(visible);
  if (!from || !target || reducedMotion() || typeof HTMLElement.prototype.animate !== "function") {
    bump();
    return Promise.resolve();
  }
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const dx = b.left + b.width / 2 - x0;
  const dy = b.top + b.height / 2 - y0;
  const dot = document.createElement("div");
  dot.className = "mff-fly-dot";
  dot.setAttribute("aria-hidden", "true");
  dot.style.left = `${x0}px`;
  dot.style.top = `${y0}px`;
  document.body.appendChild(dot);
  const lift = Math.min(-60, dy * 0.5 - 90);
  const anim = dot.animate(
    [
      { transform: "translate(-50%, -50%) translate(0px, 0px) scale(0.6)", opacity: 0.4 },
      { transform: `translate(-50%, -50%) translate(${dx * 0.45}px, ${lift}px) scale(1.15)`, opacity: 1, offset: 0.45 },
      { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0.9 },
    ],
    { duration: 560, easing: "cubic-bezier(0.55, 0, 0.25, 1)" },
  );
  return anim.finished
    .catch(() => undefined)
    .then(() => {
      dot.remove();
      bump();
    });
}
