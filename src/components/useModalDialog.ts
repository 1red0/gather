"use client";

import { useCallback, useEffect, useRef, type RefObject, type SyntheticEvent } from "react";

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Opens a native <dialog> as a modal when it mounts and closes it with a
 * short exit animation. A click on the backdrop or Escape closes it too,
 * unless `isDirty()` says the form holds unsaved typing: then the dialog
 * gives a small shake instead of throwing the typing away. The Cancel and ×
 * buttons always close.
 */
export function useModalDialog(ref: RefObject<HTMLDialogElement | null>, isDirty: () => boolean = () => false) {
  const closing = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, [ref]);

  const close = useCallback(() => {
    const dialog = ref.current;
    if (!dialog?.open || closing.current) return;
    if (prefersReducedMotion()) {
      dialog.close();
      return;
    }
    closing.current = true;
    dialog.classList.add("is-closing");
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      dialog.removeEventListener("animationend", onEnd);
      closing.current = false;
      dialog.classList.remove("is-closing");
      if (dialog.open) dialog.close();
    };
    // The animation ends the close; the timer covers a browser that skips it.
    const onEnd = (event: AnimationEvent) => event.target === dialog && finish();
    dialog.addEventListener("animationend", onEnd);
    setTimeout(finish, 260);
  }, [ref]);

  const nudge = useCallback(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.classList.remove("is-nudged");
    // Restart the animation when it is already running.
    void dialog.offsetWidth;
    dialog.classList.add("is-nudged");
    setTimeout(() => dialog.classList.remove("is-nudged"), 400);
  }, [ref]);

  /** Escape, or a tap outside: close, or shake when there is unsaved typing. */
  const dismiss = useCallback(() => (isDirty() ? nudge() : close()), [isDirty, nudge, close]);

  const dialogProps = {
    onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
      event.preventDefault();
      dismiss();
    },
    onClick: (event: SyntheticEvent<HTMLDialogElement>) => {
      if (event.target === ref.current) dismiss();
    },
  };

  return { close, dialogProps };
}
