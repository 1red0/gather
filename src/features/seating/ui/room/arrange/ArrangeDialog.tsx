"use client";

import { useRef } from "react";

import { t } from "@/shared/i18n";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { useArranging } from "../../../hooks/useArranging";
import { usePlanSpace } from "../../../hooks/usePlanSpace";
import type { RoomChanges } from "../../../hooks/useRoomChanges";
import type { RoomLayout } from "../../../hooks/useRoomLayout";
import type { LoadedSeating } from "../../../hooks/useSeating";
import type { Item } from "../../../model/room/items";
import { LayoutCards } from "./LayoutCards";
import { KeepLayout } from "./KeepLayout";
import { LayoutPreview } from "./LayoutPreview";
import { Legend } from "./Legend";
import { AboutLayouts, ScopePicker } from "./ScopePicker";

export interface ArrangeProps {
  seating: LoadedSeating;
  layout: RoomLayout;
  selected: Item | null;
  changes: RoomChanges;
  onClose: () => void;
}

/** On a computer: shows ways to lay the tables out, to choose one. Nothing moves until it is kept. */
export function ArrangeDialog({ seating, layout: shown, selected, changes, onClose }: ArrangeProps) {
  const box = useRef<HTMLDivElement>(null);
  const { width, screenHeight } = usePlanSpace(box);
  const arranging = useArranging(seating, shown, selected);
  const { layout } = arranging;
  const {
    room,
    resting: { features },
  } = shown;
  // A long room is at most about half as high as the screen, not as wide as the window.
  const fitting = Math.min(width || 320, (Math.max(260, screenHeight * 0.45) * room.width) / room.length);

  return (
    <SmallDialog title={t("Preset layouts")} className="arrange-dialog" onClose={onClose}>
      {(close) => (
        <>
          <div className="arrange-body">
            <p className="page-description">{t("Nothing moves until you keep it.")}</p>
            <ScopePicker arranging={arranging} />
            <div className="arrange-preview" ref={box}>
              <div style={{ width: fitting }}>
                <LayoutPreview layout={layout} room={room} features={features} width={fitting} />
              </div>
              <Legend layout={layout} />
            </div>
            <LayoutCards arranging={arranging} room={room} features={features} />
            <AboutLayouts arranging={arranging} />
          </div>
          <KeepLayout layout={layout} changes={changes} onClose={close} />
        </>
      )}
    </SmallDialog>
  );
}
