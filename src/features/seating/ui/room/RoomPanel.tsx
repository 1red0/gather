import type { ReactNode, RefObject } from "react";

import { t } from "@/shared/i18n";

import type { GuestDrop } from "../../hooks/useGuestDrop";

/** Where the panel stands, and how it closes. */
export interface PanelFrame {
  left: boolean;
  panelRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** The panel about the selected table or room item; a sheet from the bottom on a phone. */
export const RoomPanel = ({
  frame: { left, panelRef, onClose },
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
  <section
    className={`room-panel${left ? " is-left" : ""}`}
    aria-label={title}
    ref={panelRef}
    tabIndex={-1}
    {...dropProps}
  >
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
