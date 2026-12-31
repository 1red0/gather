import type { ReactNode } from "react";

import type { Ceremony } from "@/shared/domain/enums";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";

/** The panel about who comes to a ceremony: its title, a note under it, and what to do across from them. */
export function CeremonyPanel({
  ceremony,
  title,
  note,
  action,
  children,
}: {
  ceremony: Ceremony;
  title: string;
  note: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`insight-panel ceremony-guests is-${ceremony}`} aria-label={title}>
      <div className="ceremony-guests-heading">
        <div>
          <h2>
            <PlaceIcon kind={ceremony} />
            {title}
          </h2>
          <p className="field-hint">{note}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
