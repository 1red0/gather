"use client";

import { useRef } from "react";

import { t } from "@/shared/i18n";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { useArranging } from "../../../hooks/useArranging";
import { usePlanSpace } from "../../../hooks/usePlanSpace";
import type { RoomChanges } from "../../../hooks/useRoomChanges";
import type { RoomLayout } from "../../../hooks/useRoomLayout";
import type { LoadedSeating } from "../../../hooks/useSeating";
import type { Layout } from "../../../model/arranging/layouts";
import type { Item } from "../../../model/room/items";
import { tableNumber } from "../../../model/seating";
import { LayoutCards } from "./LayoutCards";
import { LayoutPreview } from "./LayoutPreview";
import { ScopePicker } from "./ScopePicker";

/** What the picture shows, in words: also for who can't see it. */
function resultText({ moving, missing }: Layout): string {
  if (missing.length)
    return t("Without a place, left beside the plan: {numbers}.", { numbers: missing.map(tableNumber).join(", ") });
  if (!moving.size) return t("Nothing would move.");
  return t("Light green: the tables that would move. The lock: the locked tables.");
}

/** Shows ways to lay the tables out, to choose one. Nothing moves until it is kept. */
export function ArrangeDialog({
  seating,
  layout: shown,
  selected,
  changes,
  onClose,
}: {
  seating: LoadedSeating;
  layout: RoomLayout;
  selected: Item | null;
  changes: RoomChanges;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { width, screenHeight } = usePlanSpace(box);
  const arranging = useArranging(seating, shown, selected);
  const { layout } = arranging;
  const {
    room,
    resting: { features },
  } = shown;
  // A long room is as high as half the screen, not as wide as the window.
  const fitting = Math.min(width || 320, (Math.max(260, screenHeight * 0.5) * room.width) / room.length);

  return (
    <SmallDialog title={t("Choose a layout")} className="arrange-dialog" onClose={onClose}>
      {(close) => (
        <>
          <div className="arrange-body">
            <p className="page-description">{t("Nothing moves until you keep it.")}</p>
            <div className="arrange-top">
              <ScopePicker arranging={arranging} />
              <div className="arrange-preview" ref={box}>
                <div style={{ width: fitting }}>
                  <LayoutPreview layout={layout} room={room} features={features} width={fitting} />
                </div>
                <p className="arrange-legend" aria-live="polite">
                  {resultText(layout)}
                </p>
              </div>
            </div>
            <LayoutCards arranging={arranging} room={room} features={features} />
          </div>
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button
              className="button button-primary"
              type="button"
              disabled={changes.saving || !layout.changes.length}
              aria-busy={changes.saving}
              onClick={() => void changes.arrange(layout).then((isSaved) => isSaved && close())}
            >
              {t("Keep this layout")}
            </button>
          </div>
        </>
      )}
    </SmallDialog>
  );
}
