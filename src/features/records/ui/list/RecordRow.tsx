import { useState, type ReactNode } from "react";

import { FilesBadge } from "@/features/attachments/ui/FilesBadge";
import { VenueCell } from "@/features/expenses/ui/VenueCell";
import type { GuestPicks } from "@/features/guests/hooks/useGuestPicks";
import type { useRsvpLinks } from "@/features/guests/hooks/useRsvpLinks";
import { isSpecialGuest } from "@/features/guests/model/pairs";
import { GuestName, RsvpSelector } from "@/features/guests/ui/GuestCells";
import { PickCheck } from "@/features/guests/ui/picked/PickCheck";
import { RsvpLinkButton } from "@/features/guests/ui/RsvpLinkButton";
import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import type { Guest, ShownGuest, Task, VenueChoice } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { ResourceList } from "../../hooks/useResourceList";
import type { RowActions } from "../../hooks/useRowActions";
import { isEmpty, recordName } from "../../model/record-text";
import type { ResourceConfig } from "../../model/resource-config";
import { ContactList, GuestPhone } from "../ContactLinks";
import { Cell, Muted, NoteLine, PaymentCell, WebLink } from "../ListCells";

/** What every row of a list needs to know and do. */
export interface RowsProps {
  config: ResourceConfig;
  list: ResourceList;
  actions: RowActions;
  links: ReturnType<typeof useRsvpLinks>;
  /** While several guests are being picked. */
  picks?: GuestPicks | undefined;
  /** The record that was just pointed out. */
  pointedId?: number | undefined;
  /** The records that no longer fit what was chosen, until something else is. */
  staying?: ReadonlySet<number> | undefined;
  onOpen: (record: ApiRecord) => void;
  onDelete: (record: ApiRecord) => void;
  /** Picks a venue as the wedding's. */
  onPick: (venue: VenueChoice) => void;
}
type RowProps = RowsProps & { record: ApiRecord };

/** Columns that render something meaningful even without a value. */
const ALWAYS_SHOWN = ["payment_status", "due_date", "done", "rsvp_status", "ceremonies", "team_menus"];

function TaskCheck({ task, saving, onToggle }: { task: Task; saving: boolean; onToggle: () => void }) {
  const { canEdit } = usePlanner();
  const { title, done } = task;
  if (!canEdit) return done ? <span className="pay-badge is-paid">{t("Done")}</span> : <Muted>{t("To do")}</Muted>;
  return (
    <label className="task-check">
      <input type="checkbox" checked={done} aria-busy={saving} onChange={onToggle} />
      <span className="visually-hidden">
        {done ? t('Mark "{title}" as not done', { title }) : t('Mark "{title}" as done', { title })}
      </span>
    </label>
  );
}

function RsvpCell({ record, actions }: RowProps) {
  const { canEdit } = usePlanner();
  return (
    <RsvpSelector
      guest={record as Guest}
      saving={actions.savingId === record.id}
      readOnly={!canEdit}
      onChange={(status) => actions.updateRsvp(record as Guest, status)}
    />
  );
}

const Files = ({ record, list: { files, table } }: RowProps) =>
  table && <FilesBadge files={files} table={table} id={record.id} />;

/** The columns with something to press, or that need more than the record itself. */
const OWN_CELLS: Partial<Record<string, (props: RowProps) => ReactNode>> = {
  done: ({ record, actions }) => (
    <TaskCheck
      task={record as Task}
      saving={actions.savingId === record.id}
      onToggle={() => void actions.toggleTask(record as Task)}
    />
  ),
  rsvp_status: RsvpCell,
  payment_status: ({ record, list }) => (
    <PaymentCell
      line={list.payments?.get(record.id)}
      option={list.venueOptions?.get(record.id)}
      booking={record.booking_status}
    />
  ),
};

/** Whether the wedding takes place at a venue; if not, a button that picks it. */
function PickMark({ record, list, onPick }: RowProps) {
  const { canEdit } = usePlanner();
  const venue = record as VenueChoice;
  if (list.isPicked(venue.id)) return <span className="pay-badge is-paid">{t("Picked")}</span>;
  if (!canEdit) return null;
  return (
    <button
      className="action-button venue-pick"
      type="button"
      aria-label={`${t("Pick for the wedding")}: ${venue.name}`}
      onClick={() => onPick(venue)}
    >
      <NavIcon name="heart" />
      {t("Pick for the wedding")}
    </button>
  );
}

function FieldCell({ field, isFirst, ...row }: RowProps & { field: string; isFirst: boolean }) {
  const { config, record, list } = row;
  const Own = OWN_CELLS[field];
  if (Own) return <Own {...row} />;
  if (config.key === "guests" && field === "name") return <GuestName guest={record as ShownGuest} />;
  if (config.key !== "venues") {
    // Nothing more to say about it than what kind of thing it is.
    const isNameless = isFirst && isEmpty(record[field]);
    return isNameless ? recordName(record, config.columns) : <Cell record={record} field={field} />;
  }
  return (
    <VenueCell
      venue={record as VenueChoice}
      field={field}
      guests={list.guests}
      confirmedGuests={list.confirmedGuests}
      badge={
        isFirst && (
          <>
            <PickMark {...row} />
            <Files {...row} />
          </>
        )
      }
    />
  );
}

/** Under the first column: the record's files, link and notes. */
const RowExtras = (row: RowProps) => (
  <>
    {row.config.key === "guests" && <GuestPhone phone={row.record.phone} />}
    {/* Venues and photo + video have a column for them. */}
    {row.config.columns.every(([field]) => field !== "contact_summary") && <ContactList record={row.record} />}
    {/* A venue's are on its name. */}
    {row.config.key !== "venues" && <Files {...row} />}
    <WebLink className="record-link" url={row.record.link}>
      {t("Open link")}
    </WebLink>
    {row.config.key !== "tasks" && <NoteLine notes={row.record.notes} />}
  </>
);

const IconAction = ({
  icon,
  text,
  name,
  className = "",
  onClick,
}: {
  icon: "edit" | "eye" | "trash";
  text: string;
  /** Of the record, so that the buttons of two rows sound different. */
  name: string;
  className?: string;
  onClick: () => void;
}) => (
  <button
    className={`action-button icon-action${className}`}
    type="button"
    title={text}
    aria-label={name ? `${text}: ${name}` : text}
    onClick={onClick}
  >
    <NavIcon name={icon} />
    <span className="action-text">{text}</span>
  </button>
);

function ActionsCell({ config, list, links, record, onOpen, onDelete }: RowProps) {
  const { canEdit } = usePlanner();
  const name = recordName(record, config.columns);
  if (!canEdit)
    return (
      <div className="row-actions">
        <IconAction icon="eye" text={t("Details")} name={name} onClick={() => onOpen(record)} />
      </div>
    );
  return (
    <div className="row-actions">
      {/* The couple and godparents always attend: no RSVP link for them. */}
      {config.key === "guests" && !isSpecialGuest(record.guest_type) && (
        <RsvpLinkButton
          guest={record as Guest}
          guests={list.records as Guest[]}
          busy={links.opening === record.id}
          onOpen={() => void links.open(record as Guest)}
        />
      )}
      <IconAction icon="edit" text={t("Edit")} name={name} onClick={() => onOpen(record)} />
      <IconAction icon="trash" text={t("Delete")} name={name} className=" delete" onClick={() => onDelete(record)} />
    </div>
  );
}

function cellClass({ config, record }: RowProps, field: string, isFirst: boolean): string {
  if (config.key === "venues") return `cell-${field} venue-cell`;
  const hidden = !isFirst && isEmpty(record[field]) && !ALWAYS_SHOWN.includes(field);
  return `cell-${field}${hidden ? " is-empty" : ""}`;
}

/** On a phone a guest is two lines, and a tap anywhere on them shows the rest (guest-cells.css). */
const FoldButton = ({ name, open, onToggle }: { name: string; open: boolean; onToggle: () => void }) => (
  <button
    className="row-toggle"
    type="button"
    aria-expanded={open}
    aria-label={t("More about {name}", { name })}
    onClick={onToggle}
  />
);

/** One record of a list, a column each. */
export function RecordRow(row: RowProps) {
  const { config, record, pointedId, staying } = row;
  const [open, setOpen] = useState(false);
  const folds = config.key === "guests";
  const className = [
    record.done === true && "is-done",
    record.id === pointedId && "is-pointed",
    staying?.has(record.id) && "is-staying",
    open && "is-open",
  ].filter(Boolean);
  return (
    <tr className={className.join(" ") || undefined} data-record={record.id}>
      {config.columns.map(([field, label], column) => (
        <td key={field} data-label={label} className={cellClass(row, field, column === 0)}>
          {column === 0 && folds && (
            <FoldButton name={plainText(record.name)} open={open} onToggle={() => setOpen(!open)} />
          )}
          {column === 0 && row.picks && <PickCheck picks={row.picks} record={record} />}
          <FieldCell {...row} field={field} isFirst={column === 0} />
          {column === 0 && <RowExtras {...row} />}
        </td>
      ))}
      <td className="cell-actions">
        <ActionsCell {...row} />
      </td>
    </tr>
  );
}
