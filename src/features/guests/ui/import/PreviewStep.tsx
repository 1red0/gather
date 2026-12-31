import { t, tn } from "@/shared/i18n";
import { Options } from "@/shared/ui/Options";

import type { GuestImport } from "../../hooks/useGuestImport";
import { detailsOf, type PreviewRow } from "../../model/import/preview";
import type { ColumnKind } from "../../model/import/words";

const kindChoices = (): Array<[ColumnKind, string]> => [
  ["name", t("Name")],
  ["partner", t("Plus-one")],
  ["phone", t("Phone")],
  ["guest_type", t("Guest type")],
  ["guest_side", t("Side")],
  ["menu_type", t("Menu")],
  ["children", t("Children")],
  ["rsvp_status", t("RSVP")],
  ["diet", t("Allergies or diet")],
  ["notes", t("Notes")],
  ["skip", t("Leave it out")],
];

/** What each column holds, as the app understood it, for the planner to correct. */
const ColumnPicks = ({ kinds, sampleOf, setKind }: GuestImport) => (
  <fieldset className="import-columns">
    <legend>{t("What each column is")}</legend>
    {kinds.map((kind, at) => (
      <label key={at} className="form-field">
        <span>{sampleOf(at) || t("Column {n}", { n: at + 1 })}</span>
        <select value={kind} onChange={(event) => setKind(at, event.target.value as ColumnKind)}>
          <Options choices={kindChoices()} />
        </select>
      </label>
    ))}
  </fieldset>
);

function Row({ row, onTick }: { row: PreviewRow; onTick: (ticked: boolean) => void }) {
  const { guest, problem, warnings } = row;
  const name = guest.partner ? t("{a} and {b}", { a: guest.name, b: guest.partner.name }) : guest.name;
  return (
    <li className={row.ticked ? undefined : "is-left-out"}>
      <label>
        <input
          type="checkbox"
          checked={row.ticked}
          disabled={problem !== null}
          onChange={(event) => onTick(event.target.checked)}
        />
        <span>
          <strong>{name || t("Line {n}", { n: row.line })}</strong>
          <small>{detailsOf(guest)}</small>
          {[problem, ...warnings].filter(Boolean).map((why) => (
            <small key={why} className="import-warning">
              {why}
            </small>
          ))}
        </span>
      </label>
    </li>
  );
}

/** Who will be added, before they are: rows can be unticked, and columns read otherwise. */
export function PreviewStep({ list }: { list: GuestImport }) {
  const leftOut = list.rows.filter((row) => !row.ticked).length;
  return (
    <div className="form-grid">
      {list.kinds.length > 1 && <ColumnPicks {...list} />}
      <div className="is-wide import-preview">
        <p className="field-hint" role="status">
          {tn(list.people, "{n} guest will be added", "{n} guests will be added")}
          {leftOut > 0 && ` · ${tn(leftOut, "{n} line left out", "{n} lines left out")}`}
        </p>
        <ul>
          {list.rows.map((row) => (
            <Row key={row.line} row={row} onTick={(ticked) => list.tick(row.line, ticked)} />
          ))}
        </ul>
      </div>
    </div>
  );
}
