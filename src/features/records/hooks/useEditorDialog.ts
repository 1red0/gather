"use client";

import { useEffect, useRef, type RefObject, type SyntheticEvent } from "react";

import { markWrongFields, unmarkField, unmarkRight } from "@/shared/client/field-problems";
import { useModalDialog } from "@/shared/hooks/useModalDialog";
import { t } from "@/shared/i18n";

/**
 * The dialog around a form. Once something is typed, a stray tap outside or
 * Escape shakes it instead of closing it and losing the typing. Fields that
 * are wrong are marked, each with its reason (field-problems.ts), and `say`
 * tells beside Save that there are some, until none is left.
 */
export function useEditorDialog(ref: RefObject<HTMLDialogElement | null>, say: (error: string | null) => void) {
  const dirty = useRef(false);
  /** Some fields are marked. */
  const marked = useRef(false);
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
  // after every change, take the mark off fields that are right by now.
  useEffect(() => {
    if (!marked.current || !ref.current || !unmarkRight(ref.current)) return;
    marked.current = false;
    say(null);
  });

  return {
    ...modal,
    markDirty,
    /** For a link that leads out of the form: with something typed in it, the form asks first. */
    leaveBy: (event: SyntheticEvent) => {
      if (!dirty.current) return;
      event.preventDefault();
      modal.dismiss();
    },
    /** Marks the fields that are wrong; true when there is any. */
    hasWrongFields: (form: HTMLFormElement) => {
      marked.current = markWrongFields(form);
      if (marked.current) say(t("Check the fields marked in red."));
      return marked.current;
    },
    formProps: {
      // The browser's own bubbles are in its language, one at a time.
      noValidate: true,
      onInput: markDirty,
      onChange: (event: SyntheticEvent<HTMLFormElement>) => {
        markDirty();
        unmarkField(event.target as Element);
      },
    },
    /** The form is empty again, for the next record: nothing is unsaved, and typing starts at the top. */
    startNext: () => {
      dirty.current = false;
      marked.current = false;
      // After the question about a name on the list, which gives the focus back to the button.
      setTimeout(() => {
        ref.current?.scrollTo({ top: 0 });
        ref.current?.querySelector<HTMLElement>(".form-grid input")?.focus({ preventScroll: true });
      });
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
