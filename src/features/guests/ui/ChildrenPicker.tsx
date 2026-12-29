"use client";

import { useState } from "react";

import { MAX_CHILDREN, childMenusFor, type ChildMenu } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import { MenuChoice } from "@/shared/ui/MenuIcon";
import { lockProps, useViewOnly } from "@/shared/ui/ViewOnly";

const MENU_LABEL: Record<ChildMenu, string> = {
  child: "Children's standard menu",
  vegetarian: "Children's vegetarian menu",
};

/** What each child eats. */
function ChildrenMenus({
  menus,
  onChange,
  idPrefix,
}: {
  menus: ChildMenu[];
  onChange: (menus: ChildMenu[]) => void;
  idPrefix: string;
}) {
  return (
    <div className="children-menus">
      {menus.map((menu, index) => (
        <div key={index} className="form-field">
          <span>{t("Child {n}", { n: index + 1 })}</span>
          <MenuChoice
            name={`${idPrefix}-menu-${index + 1}`}
            label={t("Child {n}", { n: index + 1 })}
            value={menu}
            options={(Object.keys(MENU_LABEL) as ChildMenu[]).map((value) => [value, t(MENU_LABEL[value])] as const)}
            onChange={(value) => onChange(menus.map((item, at) => (at === index ? value : item)))}
          />
        </div>
      ))}
    </div>
  );
}

/** A number changed with − and +, or typed. */
function Stepper({
  id,
  label,
  count,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  count: number;
  min: number;
  max: number;
  onChange: (count: number) => void;
}) {
  const viewOnly = useViewOnly();
  // What is being typed, which may be empty for a moment; otherwise the count.
  const [draft, setDraft] = useState<string | null>(null);

  const setCount = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  const step = (delta: number) => {
    setDraft(null);
    setCount(count + delta);
  };

  return (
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
        id={id}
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
  );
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
  return (
    <div className="children-picker">
      <label className="form-field" htmlFor={`${idPrefix}-count`}>
        <span>{label}</span>
      </label>
      <Stepper
        id={`${idPrefix}-count`}
        label={label}
        count={count}
        min={min}
        // A count already over the limit can only go down, one at a time.
        max={Math.max(max, count)}
        onChange={(next) => onChange(childMenusFor(next, menus))}
      />
      {withMenus && count > 0 && <ChildrenMenus menus={menus} onChange={onChange} idPrefix={idPrefix} />}
    </div>
  );
}
