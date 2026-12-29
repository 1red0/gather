import type { ReactNode } from "react";

import { PanelTitle } from "./PageTitle";

/** Several settings on one card, under a title saying whom they are about. */
export function SettingsGroup({
  id,
  icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="settings-group" aria-labelledby={`${id}-title`}>
      <PanelTitle icon={icon} id={`${id}-title`}>
        {title}
      </PanelTitle>
      <p className="page-description">{description}</p>
      <div className="insight-panel settings-panel">{children}</div>
    </section>
  );
}

/** One setting: what it is on the left, the controls on the right (below, on narrow screens). The hint's id is `<id>-hint`. */
export function SettingsRow({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="settings-row" aria-labelledby={`${id}-title`}>
      <div className="settings-about">
        <h3 id={`${id}-title`}>{title}</h3>
        {hint && <p id={`${id}-hint`}>{hint}</p>}
      </div>
      <div className="settings-control">{children}</div>
    </section>
  );
}
