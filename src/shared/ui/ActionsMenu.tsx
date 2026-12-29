"use client";

import { useEffect, useRef, useState } from "react";

import { NavIcon } from "./Icons";

export interface MenuAction {
  label: string;
  onClick: () => void;
  /** In red, for what can't be undone. */
  danger?: boolean;
}

/** Room a menu of a few actions needs under its button; with less, it opens above. */
const ROOM_BELOW = 280;

/** A ⋯ button that opens the less used actions of a card or row. Shows nothing when there are none. */
export function ActionsMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<"below" | "above" | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(null);
      buttonRef.current?.focus();
    };
    // Tab went on to something else.
    const onFocus = (event: FocusEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    if (open || !buttonRef.current) return setOpen(null);
    const { top, bottom } = buttonRef.current.getBoundingClientRect();
    setOpen(window.innerHeight - bottom < ROOM_BELOW && top > ROOM_BELOW ? "above" : "below");
  }

  if (!actions.length) return null;
  return (
    <div className="actions-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        className="icon-button"
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open !== null}
        onClick={toggle}
      >
        <NavIcon name="more" />
      </button>
      {open && (
        <ul className={`actions-menu-list is-${open}`}>
          {actions.map((action) => (
            <li key={action.label}>
              <button
                className={action.danger ? "is-danger" : undefined}
                type="button"
                onClick={() => {
                  setOpen(null);
                  // A dialog that opens now gives the focus back here when it closes.
                  buttonRef.current?.focus();
                  action.onClick();
                }}
              >
                {action.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
