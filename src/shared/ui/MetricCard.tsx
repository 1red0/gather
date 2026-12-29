import { NumberArt } from "@/shared/appearance/Look";

import { NavIcon } from "./Icons";

/** One big number with what it counts above it and a detail below. */
export function MetricCard({
  icon,
  label,
  value,
  detail,
  art,
  accent = "",
}: {
  icon: string;
  label: string;
  value: number | string;
  detail: string;
  /** Which of the look's drawings goes behind the number. */
  art: number;
  accent?: "" | "metric-green" | "metric-coral" | "metric-gold";
}) {
  return (
    <article className={`metric-card ${accent}`}>
      <span>
        <NavIcon name={icon} />
        {label}
      </span>
      <strong>{value}</strong>
      <small>{detail}</small>
      <NumberArt kind={art} />
    </article>
  );
}
