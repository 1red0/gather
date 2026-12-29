/**
 * The home page shows the demo's real screens in small frames, once a visitor picks a
 * look the stored pictures don't have (LiveScreen in HomeAppearance.tsx). The page in
 * such a frame is only looked at: it isn't a visit, and it says when it can be shown.
 */

/** The frame this page is shown in on the home page; null for a page of its own. */
export const previewFrame = (): Element | null => (typeof window === "undefined" ? null : window.frameElement);

/** Marks the frame once the screen inside has its data, so it never shows half made. Answers with how to stop waiting. */
export function markWhenReady(frame: Element): () => void {
  const root = document.documentElement;
  root.dataset.preview = "";
  const check = () => {
    if (!document.querySelector("main h1") || document.querySelector('main [aria-busy="true"]')) return;
    seen.disconnect();
    frame.setAttribute("data-ready", "");
  };
  const seen = new MutationObserver(check);
  seen.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-busy"] });
  check();
  return () => seen.disconnect();
}
