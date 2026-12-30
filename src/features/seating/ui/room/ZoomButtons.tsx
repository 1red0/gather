import { t } from "@/shared/i18n";

import { zoomStep } from "../../model/room/view";

export interface ZoomProps {
  /** 1 shows the whole room. */
  zoom: number;
  onZoom: (zoom: number) => void;
}

/** At its last step a button stays focusable, so the keyboard keeps its place. */
export function ZoomButtons({ zoom, onZoom }: ZoomProps) {
  const steps = [
    { sign: "−", name: t("Zoom out"), to: zoomStep(zoom, "out"), className: "icon-button" },
    { sign: `${Math.round(zoom * 100)}%`, name: t("Fit the room"), to: 1, className: "room-zoom-level" },
    { sign: "+", name: t("Zoom in"), to: zoomStep(zoom, "in"), className: "icon-button" },
  ];
  return (
    <span className="room-zoom" role="group" aria-label={t("Zoom")}>
      {steps.map(({ sign, name, to, className }) => (
        <button
          key={name}
          type="button"
          className={className}
          title={name}
          aria-label={name}
          aria-disabled={to === zoom}
          onClick={() => {
            if (to !== zoom) onZoom(to);
          }}
        >
          {sign}
        </button>
      ))}
    </span>
  );
}
