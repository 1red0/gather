"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";

import { useCards } from "@/shared/hooks/useCards";
import { t } from "@/shared/i18n";

import { PanelHeading } from "./Panel";

/** A panel of details: open where there is room, and on phones closed until its button is pressed. */
export function FoldingPanel({
  className = "",
  children,
  ...heading
}: Omit<ComponentProps<typeof PanelHeading>, "aside"> & { className?: string; children: ReactNode }) {
  const id = useId();
  const cards = useCards();
  const [opened, setOpened] = useState(false);
  const open = opened || !cards;
  return (
    <section className={`insight-panel ${className}${open ? "" : " is-folded"}`}>
      <PanelHeading
        {...heading}
        aside={
          cards && (
            <button
              className="button button-secondary"
              type="button"
              aria-expanded={open}
              aria-controls={id}
              aria-label={open ? t("Hide: {title}", heading) : t("Show: {title}", heading)}
              onClick={() => setOpened(!opened)}
            >
              {open ? t("Hide") : t("Show")}
            </button>
          )
        }
      />
      <div id={id} hidden={!open}>
        {children}
      </div>
    </section>
  );
}
