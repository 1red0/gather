"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";

import { closeOnBack } from "@/shared/client/back-button";
import { doNothing } from "@/shared/nothing";

import { useFocusBack } from "./useFocusPlace";

/**
 * Notes how wide the page's scrollbar is, for styles/base.css to keep its room
 * free while a dialog hides it. A dialog opened over another finds it gone
 * already, so what the first one noted stays.
 */
function noteScrollbarWidth() {
  if (document.querySelector("dialog[open]")) return;
  const root = document.documentElement;
  root.style.setProperty("--scrollbar-width", `${window.innerWidth - root.clientWidth}px`);
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Opens it when it mounts; what opened it has the focus again afterwards. */
function useOpen(ref: RefObject<HTMLDialogElement | null>) {
  useFocusBack();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    noteScrollbarWidth();
    dialog.showModal();
    // A question starts on the answer that changes nothing, not on the ×.
    dialog.querySelector<HTMLElement>("[data-starts-here]")?.focus();
  }, [ref]);
}

/** Plays the exit animation, then calls `onEnd` once. */
function playExit(dialog: HTMLDialogElement, onEnd: () => void) {
  const ended = new AbortController();
  const finish = () => {
    if (ended.signal.aborted) return;
    ended.abort();
    dialog.classList.remove("is-closing");
    onEnd();
  };
  dialog.classList.add("is-closing");
  dialog.addEventListener("animationend", (event) => event.target === dialog && finish(), { signal: ended.signal });
  // The animation ends the close; the timer covers a browser that skips it.
  setTimeout(finish, 260);
}

/**
 * Opens a native <dialog> as a modal when it mounts and closes it with a
 * short exit animation. The page behind doesn't scroll meanwhile
 * (styles/dialogs.css). A click on the backdrop, Escape or Back closes it too,
 * unless `isDirty()` says the form holds unsaved typing: then the dialog
 * gives a small shake and `askedToDiscard` turns true, so the dialog can say
 * why and offer Discard. The Cancel and × buttons always close.
 */
export function useModalDialog(ref: RefObject<HTMLDialogElement | null>, isDirty: () => boolean = () => false) {
  const closing = useRef(false);
  const [askedToDiscard, setAskedToDiscard] = useState(false);

  useOpen(ref);

  // Once it starts closing, Back is about the page again.
  const stopBack = useRef(doNothing);

  const close = useCallback(() => {
    const dialog = ref.current;
    if (!dialog?.open || closing.current) return;
    stopBack.current();
    if (prefersReducedMotion()) {
      dialog.close();
      return;
    }
    closing.current = true;
    playExit(dialog, () => {
      closing.current = false;
      if (dialog.open) dialog.close();
    });
  }, [ref]);

  const nudge = useCallback(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.classList.remove("is-nudged");
    // Restart the animation when it is already running.
    dialog.getBoundingClientRect();
    dialog.classList.add("is-nudged");
    setTimeout(() => dialog.classList.remove("is-nudged"), 400);
  }, [ref]);

  /** Escape, Back, or a tap outside: close, or shake when there is unsaved typing. */
  const dismiss = useCallback(() => {
    if (!isDirty()) return close();
    setAskedToDiscard(true);
    nudge();
  }, [isDirty, nudge, close]);

  const onBack = useEffectEvent(dismiss);
  useEffect(() => {
    stopBack.current = closeOnBack(onBack);
    return () => stopBack.current();
  }, []);

  const dialogProps = {
    // Escape is caught here rather than through the dialog's cancel event:
    // browsers let a page refuse that event only once per key press series,
    // so a third Escape would close the dialog and lose the typing.
    onKeyDown: (event: KeyboardEvent<HTMLDialogElement>) => {
      if (event.key !== "Escape") return;
      // A field's own Escape (closing a suggestion list, clearing search) comes first.
      if (event.defaultPrevented) return;
      event.preventDefault();
      dismiss();
    },
    onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
      // React also hands over the cancel of a dialog opened inside this one.
      if (event.target !== ref.current) return;
      event.preventDefault();
      dismiss();
    },
    onClick: (event: SyntheticEvent<HTMLDialogElement>) => {
      if (event.target === ref.current) dismiss();
    },
  };

  return { close, dismiss, dialogProps, askedToDiscard, keepEditing: () => setAskedToDiscard(false) };
}
