import type { KeyboardEvent, ReactNode } from "react";

const STEPS: Partial<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** The arrows choose the option beside, as in a browser's own radio buttons, and go round at the ends. */
function chooseBeside(event: KeyboardEvent<HTMLButtonElement>) {
  const step = STEPS[event.key];
  if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
  const group = event.currentTarget.closest('[role="radiogroup"]');
  const options = [...(group?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])];
  const place = options.indexOf(event.currentTarget);
  const beside = options.at((place + step) % options.length);
  if (!beside) return;
  event.preventDefault();
  beside.focus();
  beside.click();
}

export interface RadioOption<T> {
  value: T;
  content: ReactNode;
  /** For an option that is only a drawing; its tooltip too. */
  name?: string;
  title?: string;
}

/** Buttons of which one is chosen: one stop for Tab, and the arrows move between them. */
export function RadioGroup<T extends string | number>({
  className,
  options,
  chosen,
  onPick,
  ...label
}: {
  className: string;
  options: Array<RadioOption<T>>;
  /** Null until the browser says what it is. */
  chosen: T | null;
  onPick: (value: T) => void;
} & ({ "aria-label": string } | { "aria-labelledby": string })) {
  const stop = options.some(({ value }) => value === chosen) ? chosen : options[0]?.value;
  return (
    <div className={className} role="radiogroup" {...label}>
      {options.map(({ value, content, name, title = name }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={value === chosen}
          aria-label={name}
          title={title}
          tabIndex={value === stop ? 0 : -1}
          className={value === chosen ? "is-active" : undefined}
          onKeyDown={chooseBeside}
          onClick={() => onPick(value)}
        >
          {content}
        </button>
      ))}
    </div>
  );
}
