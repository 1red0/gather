"use client";

import { useRef, useState, type ReactNode } from "react";

import { useCloseOutside } from "@/shared/hooks/useCloseOutside";

import { NavIcon } from "./Icons";

/** Buttons used less often: side by side where there is room, behind a ⋯ button on phones (more-actions.css). */
export function MoreActions({ label, children }: { label: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useCloseOutside(root, open, (byEscape) => {
    setOpen(false);
    if (byEscape) toggle.current?.focus();
  });
  return (
    <div className={`more-actions${open ? " is-open" : ""}`} ref={root}>
      <button
        ref={toggle}
        className="icon-button more-toggle"
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <NavIcon name="more" />
      </button>
      <div className="more-actions-list">{children}</div>
    </div>
  );
}
