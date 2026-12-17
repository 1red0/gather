"use client";

import { useState } from "react";

import { t } from "@/lib/i18n";

export type ChildMenu = "child" | "standard" | "vegetarian";

/** Most children one invitation can bring (the server's limit too). */
export const MAX_CHILDREN = 10;

const MENU_LABEL: Record<ChildMenu, string> = {
  child: "Children's menu",
  standard: "Standard",
  vegetarian: "Vegetarian",
};

/** One menu per child; new children get the children's menu. */
export function resizeMenus(menus: ChildMenu[], count: number): ChildMenu[] {
  return Array.from({ length: count }, (_, index) => menus[index] ?? "child");
}

/**
 * How many children come (− / + buttons, or typed: digits only) and what
 * each one eats. The number of menus is the number of children.
 */
export function ChildrenPicker({
  menus,
  onChange,
  min = 0,
  label,
  idPrefix = "children",
  withMenus = true,
}: {
  menus: ChildMenu[];
  onChange: (menus: ChildMenu[]) => void;
  /** 1 on the RSVP link once they said "yes"; 0 in the guest editor. */
  min?: number;
  label: string;
  idPrefix?: string;
  /** False where no meal is served (a guest coming to the ceremonies only): just the count. */
  withMenus?: boolean;
}) {
  const count = menus.length;
  // What is being typed, which may be empty for a moment; otherwise the count.
  const [draft, setDraft] = useState<string | null>(null);

  const setCount = (next: number) => onChange(resizeMenus(menus, Math.min(MAX_CHILDREN, Math.max(min, next))));
  const step = (delta: number) => {
    setDraft(null);
    setCount(count + delta);
  };

  return (
    <div className="children-picker">
      <label className="form-field" htmlFor={`${idPrefix}-count`}>
        <span>{label}</span>
      </label>
      <div className="stepper" role="group" aria-label={label}>
        <button type="button" className="stepper-button" aria-label={t("One child less")} disabled={count <= min} onClick={() => step(-1)}>
          −
        </button>
        <input
          id={`${idPrefix}-count`}
          type="text"
          name="children_count"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={2}
          autoComplete="off"
          value={draft ?? String(count)}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 2);
            setDraft(digits);
            if (digits !== "") setCount(Number(digits));
          }}
          onBlur={() => setDraft(null)}
        />
        <button type="button" className="stepper-button" aria-label={t("One child more")} disabled={count >= MAX_CHILDREN} onClick={() => step(1)}>
          +
        </button>
      </div>
      {withMenus && count > 0 && (
        <div className="children-menus">
          {menus.map((menu, index) => (
            <label key={index} className="form-field">
              <span>{t("Child {n}", { n: index + 1 })}</span>
              <select
                name={`child_menu_${index + 1}`}
                value={menu}
                onChange={(event) => onChange(menus.map((item, at) => (at === index ? (event.target.value as ChildMenu) : item)))}
              >
                {(Object.keys(MENU_LABEL) as ChildMenu[]).map((value) => (
                  <option key={value} value={value}>{t(MENU_LABEL[value])}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
