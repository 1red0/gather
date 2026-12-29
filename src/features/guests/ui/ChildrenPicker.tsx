"use client";

import { useState } from "react";

import { MAX_CHILDREN } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import { MenuChoice } from "@/shared/ui/MenuIcon";
import { lockProps, useViewOnly } from "@/shared/ui/ViewOnly";

/** A child's menu: the children's standard ("child") or vegetarian menu. */
export type ChildMenu = "child" | "vegetarian";

const MENU_LABEL: Record<ChildMenu, string> = {
  child: "Children's standard menu",
  vegetarian: "Children's vegetarian menu",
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
  max = MAX_CHILDREN,
  label,
  idPrefix = "children",
  withMenus = true,
}: {
  menus: ChildMenu[];
  onChange: (menus: ChildMenu[]) => void;
  /** 1 on the RSVP link once they said "yes"; 0 in the guest editor. */
  min?: number;
  /** Fewer in the guest editor when the other half of the pair already brings some. */
  max?: number;
  label: string;
  idPrefix?: string;
  /** False where no meal is served (a guest coming to the ceremonies only): just the count. */
  withMenus?: boolean;
}) {
  const count = menus.length;
  const viewOnly = useViewOnly();
  // What is being typed, which may be empty for a moment; otherwise the count.
  const [draft, setDraft] = useState<string | null>(null);

  // A count already over the limit can only go down, one at a time.
  const setCount = (next: number) => onChange(resizeMenus(menus, Math.min(Math.max(max, count), Math.max(min, next))));
  const step = (delta: number) => {
    setDraft(null);
    setCount(count + delta);
  };

  return (
    <div className="children-picker">
      <label className="form-field" htmlFor={`${idPrefix}-count`}>
        <span>{label}</span>
      </label>
      <div className={`stepper${viewOnly ? " is-locked" : ""}`} role="group" aria-label={label}>
        <button
          type="button"
          className="stepper-button"
          aria-label={t("One child less")}
          disabled={viewOnly || count <= min}
          onClick={() => step(-1)}
        >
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
          {...lockProps(viewOnly)}
          value={draft ?? String(count)}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 2);
            setDraft(digits);
            if (digits !== "") setCount(Number(digits));
          }}
          onBlur={() => setDraft(null)}
        />
        <button
          type="button"
          className="stepper-button"
          aria-label={t("One child more")}
          disabled={viewOnly || count >= max}
          onClick={() => step(1)}
        >
          +
        </button>
      </div>
      {withMenus && count > 0 && (
        <div className="children-menus">
          {menus.map((menu, index) => (
            <div key={index} className="form-field">
              <span>{t("Child {n}", { n: index + 1 })}</span>
              <MenuChoice
                name={`${idPrefix}-menu-${index + 1}`}
                label={t("Child {n}", { n: index + 1 })}
                value={menu}
                options={(Object.keys(MENU_LABEL) as ChildMenu[]).map(
                  (value) => [value, t(MENU_LABEL[value])] as const,
                )}
                onChange={(value) => onChange(menus.map((item, at) => (at === index ? value : item)))}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
