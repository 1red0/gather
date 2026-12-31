import { choices } from "@/features/records/model/choices";
import { IMPORTED_SIDES, IMPORTED_TYPES } from "@/shared/domain/schemas/guest-import";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { Options } from "@/shared/ui/Options";

import type { GuestImport } from "../../hooks/useGuestImport";
import { textOf } from "../../model/import/cells";
import { ExampleFileButton } from "./ExampleFileButton";
import { ImportExamples } from "./ImportExamples";

const EXAMPLE = "Ana Popescu\nMihai și Ioana Dinu\nElena Radu, 0722 334 455";

const only = (name: "guest_type" | "guest_side", kept: readonly string[]) =>
  choices(name).filter(([value]) => kept.includes(value));

/** What holds for everyone the list says nothing else about. */
function ForEveryone({ defaults, setDefaults }: GuestImport) {
  const tick = (name: "attends_church" | "attends_city_hall", label: string) => (
    <label className="checkbox-inline">
      <input
        type="checkbox"
        name={name}
        checked={defaults[name]}
        onChange={(event) => setDefaults({ ...defaults, [name]: event.target.checked })}
      />
      <span>{label}</span>
    </label>
  );
  const pick = (
    name: "guest_type" | "guest_side" | "menu_type",
    label: string,
    options: ReturnType<typeof choices>,
  ) => (
    <label className="form-field">
      <span>{label}</span>
      <select
        name={name}
        value={defaults[name]}
        onChange={(event) => setDefaults({ ...defaults, [name]: event.target.value })}
      >
        <Options choices={options} />
      </select>
    </label>
  );
  return (
    <fieldset className="import-defaults">
      <legend>{t("For everyone the list doesn't say otherwise about")}</legend>
      {pick("guest_type", t("Guest type"), only("guest_type", IMPORTED_TYPES))}
      {pick("guest_side", t("Side"), only("guest_side", IMPORTED_SIDES))}
      {pick("menu_type", t("Menu"), choices("menu_type"))}
      {tick("attends_church", t("Comes to the church"))}
      {tick("attends_city_hall", t("Comes to City Hall"))}
    </fieldset>
  );
}

const FromFile = ({ onRead }: { onRead: (text: string) => void }) => (
  <span className="button button-secondary file-button import-file">
    <NavIcon name="paperclip" />
    <span aria-hidden="true">{t("Open a CSV file")}</span>
    <input
      type="file"
      accept=".csv,.tsv,.txt,text/csv,text/plain"
      aria-label={t("Open a CSV file")}
      onChange={async ({ target }) => {
        const file = target.files?.[0];
        if (file) onRead(textOf(await file.arrayBuffer()));
        target.value = "";
      }}
    />
  </span>
);

/** The list itself, and what holds for everyone on it. */
export function PasteStep({ list }: { list: GuestImport }) {
  return (
    <div className="form-grid">
      <label className="form-field is-wide">
        <span>{t("The list")}</span>
        <textarea
          className="import-text"
          name="list"
          rows={6}
          autoCapitalize="words"
          autoComplete="off"
          spellCheck={false}
          placeholder={EXAMPLE}
          value={list.text}
          onChange={(event) => list.setText(event.target.value)}
        />
        <small className="field-hint">
          {t(
            "One guest or one pair on each line, from WhatsApp, Notes or an email. From Excel or Google Sheets, copy the cells with their headings: name, phone, side, menu, children.",
          )}
        </small>
      </label>
      <div className="import-files">
        <FromFile onRead={list.setText} />
        <ExampleFileButton />
      </div>
      <ImportExamples />
      <ForEveryone {...list} />
    </div>
  );
}
