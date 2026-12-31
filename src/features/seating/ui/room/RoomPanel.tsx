import type { ReactNode, RefObject } from "react";

import { t } from "@/shared/i18n";

import type { GuestDrop } from "../../hooks/useGuestDrop";

/** How the panel is found, and how it closes. */
export interface PanelFrame {
  panelRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** The panel about the selected table or room item: over the list of guests, beside a plan that fills the screen, or a sheet from the bottom on a phone. */
export const RoomPanel = ({
  frame: { panelRef, onClose },
  title,
  details,
  dropProps,
  children,
}: {
  frame: PanelFrame;
  title: string;
  details: string;
  /** Guests can be dropped on it, as on its table. */
  dropProps?: ReturnType<GuestDrop["dropProps"]>;
  children?: ReactNode;
}) => (
  <section className="room-panel" aria-label={title} ref={panelRef} tabIndex={-1} {...dropProps}>
    <header>
      <div>
        <strong>{title}</strong>
        <span>{details}</span>
      </div>
      <button className="icon-button" type="button" aria-label={t("Close")} onClick={onClose}>
        ×
      </button>
    </header>
    {children}
  </section>
);
