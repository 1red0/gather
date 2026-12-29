"use client";

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Ends every movement under an element, with its style worked out again. */
export function settle(element: Element) {
  for (const animation of element.getAnimations({ subtree: true })) animation.finish();
  getComputedStyle(element).getPropertyValue("opacity");
}
