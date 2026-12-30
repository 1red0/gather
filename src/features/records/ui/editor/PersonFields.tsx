import type { ReactNode } from "react";

import { t } from "@/shared/i18n";

import { choices } from "../../model/choices";
import type { PersonValues } from "../../model/editor/values";
import { Control } from "./Control";

/** A part of the form about somebody else. */
export const Section = ({ title, about, children }: { title: string; about: ReactNode; children?: ReactNode }) => (
  <section className="partner-details">
    <div className="partner-heading">
      <h3>{title}</h3>
      {about}
    </div>
    {children}
  </section>
);

/** Fields for another person beside the guest (plus-one, partner): name, menu and phone. */
export function PersonFields({
  prefix = "",
  nameLabel = t("Full name"),
  required = true,
  values,
  onChange,
  children,
}: {
  /** Before the fields' names, so that two people in a form don't share them. */
  prefix?: string;
  nameLabel?: string | undefined;
  required?: boolean;
  values: PersonValues;
  onChange: (values: PersonValues) => void;
  children?: ReactNode;
}) {
  return (
    <div className="partner-field-grid">
      <Control
        field={{ name: `${prefix}name`, label: nameLabel, required }}
        value={values.name}
        onChange={(name) => onChange({ ...values, name: String(name) })}
      />
      <Control
        field={{ name: `${prefix}menu_type`, label: t("Menu"), kind: "select", required }}
        choices={choices("menu_type")}
        value={values.menu_type}
        onChange={(menu) => onChange({ ...values, menu_type: String(menu) })}
      />
      <Control
        field={{ name: `${prefix}phone`, label: t("Phone"), kind: "tel" }}
        value={values.phone}
        onChange={(phone) => onChange({ ...values, phone: String(phone) })}
      />
      {children}
    </div>
  );
}
