import { useRef, useState, type KeyboardEvent } from "react";

/**
 * An answer picked from a closed list. The arrow keys (and the wheel) walk
 * through the answers one by one, so what they reach is only a draft: Enter or
 * leaving the field saves it, Escape takes it back. What is picked with a tap
 * or the mouse is saved at once.
 */
export function useAnswerDraft(answer: string, saving: boolean, onSave: (answer: string) => void) {
  const isStepping = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const isDraft = draft !== null && draft !== answer;

  function save() {
    setDraft(null);
    if (isDraft && !saving) onSave(draft);
  }

  function pick(value: string) {
    if (saving) return;
    if (isStepping.current) setDraft(value);
    else onSave(value);
  }

  function onKeyDown(event: KeyboardEvent) {
    isStepping.current = true;
    if (!isDraft || !["Enter", "Escape"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Enter") save();
    else setDraft(null);
  }

  // Safari tells of no change when the arrows reach the same answer again after Escape.
  function onKeyUp(event: KeyboardEvent<HTMLSelectElement>) {
    const reached = event.currentTarget.value;
    if (reached !== (draft ?? answer)) pick(reached);
  }

  return {
    value: draft ?? answer,
    isDraft,
    fieldProps: {
      onChange: (event: { target: { value: string } }) => pick(event.target.value),
      onBlur: save,
      onKeyDown,
      onKeyUp,
      onWheel: () => {
        isStepping.current = true;
      },
      onPointerDown: () => {
        isStepping.current = false;
      },
    },
  };
}
