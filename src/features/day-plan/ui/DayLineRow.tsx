import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { usePlanner } from "@/shared/ui/PlannerContext";
import type { DayMoment } from "@/shared/domain/records";

import type { DayLine } from "../model/day-plan";

export interface MomentActions {
  onOpen: (moment: DayMoment) => void;
  onDelete: (moment: DayMoment) => void;
}

function Actions({ moment, onOpen, onDelete }: MomentActions & { moment: DayMoment }) {
  const { canEdit } = usePlanner();
  const { title } = moment;
  if (!canEdit) return null;
  return (
    <span className="day-plan-actions">
      <button
        className="action-button icon-action"
        type="button"
        title={t("Edit")}
        aria-label={`${t("Edit")}: ${title}`}
        onClick={() => onOpen(moment)}
      >
        <NavIcon name="edit" />
      </button>
      <button
        className="action-button icon-action delete"
        type="button"
        title={t("Delete")}
        aria-label={`${t("Delete")}: ${title}`}
        onClick={() => onDelete(moment)}
      >
        <NavIcon name="trash" />
      </button>
    </span>
  );
}

/** One moment of the day: its hour, what happens, where and who sees to it. */
export function DayLineRow({ line, ...actions }: MomentActions & { line: DayLine }) {
  const { time, title, place, assignee, details, kind, moment } = line;
  const about = [place, assignee].filter(Boolean).join(" · ");
  return (
    <li className={kind ? "is-event" : undefined}>
      <time dateTime={time}>{time}</time>
      <div>
        <strong>
          {kind && <PlaceIcon kind={kind} bare />}
          {title}
        </strong>
        {about && <small>{about}</small>}
        {details && <p>{details}</p>}
      </div>
      {moment ? (
        <Actions moment={moment} {...actions} />
      ) : (
        <PlannerLink className="day-plan-link" href="/event">
          {t("From The event")}
        </PlannerLink>
      )}
    </li>
  );
}
