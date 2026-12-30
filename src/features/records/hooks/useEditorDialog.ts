"use client";

import { useEffect, useRef, type RefObject, type SyntheticEvent } from "react";

import { useModalDialog } from "@/shared/hooks/useModalDialog";

/** Takes the red mark off a field; its group (a list of payments) keeps its own while another field in it is marked. */
function unmark(field: Element) {
  field.removeAttribute("aria-invalid");
  const marked = field.closest(".is-invalid");
  if (!marked?.querySelector("[aria-invalid]")) marked?.classList.remove("is-invalid");
}

/** Marks a required field left empty; true for the first of them, which gets the focus. */
function markMissing(form: HTMLFormElement, field: HTMLElement): boolean {
  field.setAttribute("aria-invalid", "true");
  field.closest(".form-field")?.classList.add("is-invalid");
  // The first empty field (a fieldset around it counts as invalid too, so skip those).
  if (form.querySelector("input:invalid, select:invalid, textarea:invalid") !== field) return false;
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center", behavior: "smooth" });
  return true;
}

/**
 * The dialog around a form. Once something is typed, a stray tap outside or
 * Escape shakes it instead of closing it and losing the typing. Fields left
 * empty are marked in red, in the app's own way instead of the browser's
 * bubble in English; `onMissing` says so.
 */
export function useEditorDialog(ref: RefObject<HTMLDialogElement | null>, onMissing: () => void) {
  const dirty = useRef(false);
  const modal = useModalDialog(ref, () => dirty.current);
  const markDirty = () => {
    dirty.current = true;
  };

  useEffect(() => {
    // With a mouse, start typing in the first field. On a phone, focusing a
    // field pops up the keyboard or, for a select, the iOS picker, so leave
    // focus on the dialog's close button instead.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      ref.current?.querySelector<HTMLElement>(".form-grid input, .form-grid select, .form-grid textarea")?.focus();
  }, [ref]);

  // One field can lock or fill in another (the bride and groom have no side):
  // after every change, take the red mark off fields that no longer miss anything.
  useEffect(() => {
    ref.current?.querySelectorAll(".is-invalid [aria-invalid]").forEach((field) => {
      if (!field.matches(":invalid")) unmark(field);
    });
    // The name field of the plus-one takes off its own mark.
    ref.current?.querySelectorAll(".is-invalid:not(:has([aria-invalid]))").forEach((group) => {
      group.classList.remove("is-invalid");
    });
  });

  return {
    ...modal,
    markDirty,
    formProps: {
      onInput: markDirty,
      onChange: (event: SyntheticEvent<HTMLFormElement>) => {
        markDirty();
        unmark(event.target as Element);
      },
      onInvalidCapture: (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (markMissing(event.currentTarget, event.target as HTMLElement)) onMissing();
      },
    },
    /** Back to the form after "Discard?": the bar goes away with its button, so the focus goes back in. */
    keepEditing: () => {
      modal.keepEditing();
      ref.current
        ?.querySelector<HTMLElement>(".form-grid :is(input, select, textarea):not(:disabled)")
        ?.focus({ preventScroll: true });
    },
  };
}
