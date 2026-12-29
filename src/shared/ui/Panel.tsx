import type { ReactNode } from "react";

import { PanelTitle } from "./PageTitle";

/** The top of a panel: a small line above its title, and what stands across from them (a link, a note, a button). */
export function PanelHeading({
  eyebrow,
  icon,
  title,
  aside,
}: {
  eyebrow: string;
  icon: string;
  title: string;
  aside?: ReactNode;
}) {
  return (
    <div className="panel-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <PanelTitle icon={icon}>{title}</PanelTitle>
      </div>
      {aside}
    </div>
  );
}
