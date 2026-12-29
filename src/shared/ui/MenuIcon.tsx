"use client";

import { useId } from "react";

import { t } from "@/shared/i18n";

import { useViewOnly } from "./ViewOnly";

export type MenuKind = "standard" | "vegetarian" | "child";

/**
 * Line drawings for the menus: a drumstick for the standard (meat) menu,
 * leaves for the vegetarian one; children's menus use the same two.
 */
const MENU_PATH: Record<Exclude<MenuKind, "child">, string> = {
  standard:
    "M9.6 14.4C7.4 12 7.9 7.5 10.8 5.3c3-2.3 7.4-1.6 8.6 1.6 1.3 3.4-1 7.6-4.6 8.4-1.9.4-3.8 0-5.2-.9zM9.6 14.4l-3.3 3.3M6.3 17.7a1.7 1.7 0 1 0-2.3 1.7 1.7 1.7 0 1 0 1.7 2.3M13 8.2c.9-.9 2.4-1 3.4-.3",
  vegetarian: "M5 19.5C5 11 10 5 19.5 4.5 19.4 14 13.5 19 5 19.5zM5 19.5 14 10M9.5 15H13M10.5 9.6v3.5",
};

const MENU_NAME: Record<MenuKind, string> = {
  standard: "Standard menu",
  vegetarian: "Vegetarian menu",
  child: "Children's standard menu",
};
/** The children's standard menu has the standard drawing (the vegetarian one has the leaves). */
const drawing = (kind: MenuKind) => (kind === "vegetarian" ? MENU_PATH.vegetarian : MENU_PATH.standard);

/** The menu's drawing; `label` makes it readable on its own (otherwise it decorates a text). */
export function MenuIcon({ kind, label = false }: { kind: MenuKind; label?: boolean }) {
  const name = t(MENU_NAME[kind] ?? MENU_NAME.standard);
  return (
    <svg
      viewBox="0 0 24 24"
      className={`menu-icon menu-icon-${kind === "vegetarian" ? "vegetarian" : "standard"}`}
      role={label ? "img" : undefined}
      aria-label={label ? name : undefined}
      aria-hidden={label ? undefined : true}
    >
      {label && <title>{name}</title>}
      <path d={drawing(kind)} />
    </svg>
  );
}

/**
 * Menu choice as buttons with their icons (a radio group): easier to tap
 * than a dropdown, and the icons show what each menu is.
 */
export function MenuChoice<Kind extends MenuKind>({
  name,
  label,
  value,
  options,
  onChange,
  required = false,
  disabled = false,
}: {
  required?: boolean | undefined;
  disabled?: boolean;
  /** The radio group's form name (made unique on the page, so two pickers never share one group). */
  name: string;
  /** Read out for the whole group (the guest's or child's name). */
  label: string;
  /** Empty while nothing is chosen yet. */
  value: Kind | "";
  options: ReadonlyArray<readonly [Kind, string]>;
  onChange: (value: Kind) => void;
}) {
  const viewOnly = useViewOnly();
  const locked = disabled || viewOnly;
  const group = `${name}-${useId()}`;
  return (
    <div className="menu-choice" role="radiogroup" aria-label={label}>
      {options.map(([kind, text]) => (
        <label
          key={kind}
          className={[value === kind && "is-checked", locked && "is-disabled"].filter(Boolean).join(" ") || undefined}
        >
          <input
            type="radio"
            name={group}
            value={kind}
            checked={value === kind}
            required={required}
            disabled={locked}
            onChange={() => onChange(kind)}
          />
          <MenuIcon kind={kind} />
          <span>{text}</span>
        </label>
      ))}
    </div>
  );
}
