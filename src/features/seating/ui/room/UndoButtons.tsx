import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { Step } from "../../model/undo-steps";

export interface UndoProps {
  /** What each would take back or do again. */
  next: { undo: Step | undefined; redo: Step | undefined };
  undo: () => void;
  redo: () => void;
}

/** With nothing left to take back a button stays focusable, so the keyboard keeps its place. */
export function UndoButtons({ next, undo, redo }: UndoProps) {
  const buttons = [
    { icon: "undo", name: t("Undo the last change"), keys: "Ctrl+Z", step: next.undo, act: undo },
    { icon: "redo", name: t("Do it again"), keys: "Ctrl+Y", step: next.redo, act: redo },
  ] as const;
  return (
    <span className="room-undo" role="group" aria-label={t("Changes on the plan")}>
      {buttons.map(({ icon, name, keys, step, act }) => (
        <button
          key={icon}
          type="button"
          className="icon-button"
          title={`${name} (${keys})${step ? `: ${step.message}` : ""}`}
          aria-label={name}
          aria-disabled={!step}
          onClick={() => {
            if (step) act();
          }}
        >
          <NavIcon name={icon} />
        </button>
      ))}
    </span>
  );
}
