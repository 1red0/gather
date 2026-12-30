"use client";

import { useEffect, useEffectEvent, useRef, type RefObject } from "react";

import { t } from "@/shared/i18n";

import { useArranging, type Arranging } from "../../../hooks/useArranging";
import { usePlanSpace } from "../../../hooks/usePlanSpace";
import { usePlanZoom } from "../../../hooks/usePlanZoom";
import { fittingWidth } from "../../../model/room/view";
import type { PlanFeature } from "../../../model/room/types";
import { ZoomButtons } from "../ZoomButtons";
import type { ArrangeProps } from "./ArrangeDialog";
import { KeepLayout } from "./KeepLayout";
import { fitText, isShort, layoutNote, patternName } from "./layout-texts";
import { LayoutPreview } from "./LayoutPreview";
import { Legend } from "./Legend";
import { AboutLayouts, ScopeMenu } from "./ScopePicker";

/** The ways to lay the tables out, side by side: the plan shows the chosen one. */
const PatternSwitch = ({
  arranging: { layouts, layout, setPattern },
  features,
}: {
  arranging: Arranging;
  features: PlanFeature[];
}) => (
  <fieldset className="arrange-switch">
    <legend className="visually-hidden">{t("Layout")}</legend>
    {layouts.map((one) => (
      <label key={one.pattern}>
        <input
          className="visually-hidden"
          type="radio"
          name="arrange-pattern"
          checked={one === layout}
          onChange={() => setPattern(one.pattern)}
        />
        <strong>{patternName(one, features)}</strong>
        <span className={`arrange-fit${isShort(one) ? " is-short" : ""}`}>{fitText(one)}</span>
      </label>
    ))}
  </fieldset>
);

/** The page comes to the plan, and the keyboard to the choices; both go back when it closes. */
function useTurn(plan: RefObject<HTMLElement | null>, sheet: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const opener = document.activeElement;
    plan.current?.scrollIntoView({ block: "start" });
    sheet.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [plan, sheet]);
}

/** Escape leaves the plan as it was, wherever the keyboard is. */
function useEscape(onClose: () => void) {
  const leave = useEffectEvent(onClose);
  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === "Escape") leave();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

/** On a phone: the plan itself shows each layout, as wide as the screen. Nothing moves until it is kept. */
export function ArrangeOnPlan({ seating, layout: shown, selected, changes, onClose }: ArrangeProps) {
  const plan = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const zooming = usePlanZoom(svg, canvas);
  const space = usePlanSpace(canvas);
  const arranging = useArranging(seating, shown, selected);
  useTurn(plan, sheet);
  useEscape(onClose);
  const { layout } = arranging;
  const {
    room,
    resting: { features },
  } = shown;
  const width = fittingWidth(space, { width: room.width, height: room.length }) * zooming.zoom;

  return (
    <div className="room-plan" ref={plan}>
      <div className="room-canvas" ref={canvas}>
        <div className="arrange-canvas" style={{ width }}>
          <LayoutPreview layout={layout} room={room} features={features} width={width} svg={svg} />
        </div>
      </div>
      <div className="room-toolbar">
        <p className="page-description">{t("Nothing moves until you keep it.")}</p>
        <ZoomButtons {...zooming} />
      </div>
      <p className="arrange-legend">{layoutNote(layout)}</p>
      <Legend layout={layout} />
      <AboutLayouts arranging={arranging} />
      <section className="arrange-sheet" aria-label={t("Preset layouts")} ref={sheet} tabIndex={-1}>
        <PatternSwitch arranging={arranging} features={features} />
        <ScopeMenu arranging={arranging} />
        <KeepLayout layout={layout} changes={changes} onClose={onClose} />
      </section>
    </div>
  );
}
