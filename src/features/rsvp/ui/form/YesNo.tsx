import type { Answer } from "../../model/rsvp-link";

/** "Yes" and "No" side by side, inside a `rsvp-choice`. */
export const YesNo = ({
  name,
  value,
  label,
  onPick,
}: {
  name: string;
  value: Answer | "" | null | undefined;
  label: (yes: boolean) => string;
  onPick: (answer: Answer) => void;
}) =>
  (["yes", "no"] as const).map((answer) => (
    <label key={answer} className={value === answer ? "is-checked" : undefined}>
      <input
        type="radio"
        name={name}
        value={answer}
        checked={value === answer}
        onChange={() => onPick(answer)}
        required
      />
      <span>{label(answer === "yes")}</span>
    </label>
  ));
