import { hasSeatedGuests } from "@/features/records/model/downloads";
import { resource } from "@/features/records/model/resources";
import { t } from "@/shared/i18n";
import { DownloadCsvButton } from "@/shared/ui/DownloadCsvButton";
import { PageTitle } from "@/shared/ui/PageTitle";
import { useCanEdit } from "@/shared/ui/PlannerContext";

import type { SeatingData } from "../hooks/useSeating";
import { ExportSeatingPdfButton } from "./ExportSeatingPdfButton";

/** A finger scrolls instead of dragging a guest, so touch screens are only told to tap. */
const HowToSeat = () => (
  <>
    <span className="hint-pointer">
      {t(
        "Add your tables, then drag guests onto them, or tap a guest and choose a table. Plus-ones always move together.",
      )}
    </span>
    <span className="hint-touch">
      {t("Add your tables, then tap a guest and choose a table. Plus-ones always move together.")}
    </span>
  </>
);

export function SeatingHeading({
  seating: { tables, guests },
  onAdd,
  onAddSeveral,
}: {
  seating: SeatingData;
  onAdd: () => void;
  onAddSeveral: () => void;
}) {
  const canEdit = useCanEdit();
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{t("A PLACE FOR EVERYONE")}</p>
        <PageTitle id="seating-title">{t("Tables & seating")}</PageTitle>
        <p className="page-description">
          {canEdit ? <HowToSeat /> : t("See who sits at each table, and who has no seat yet.")}
        </p>
      </div>
      <div className="heading-actions seating-actions no-print">
        <DownloadCsvButton path="/api/v1/export/seating" hasData={tables && hasSeatedGuests(tables, guests)} />
        <ExportSeatingPdfButton tables={tables} guests={guests} />
        {canEdit && (
          <>
            <button className="button button-secondary" type="button" onClick={onAddSeveral}>
              {t("Several tables")}
            </button>
            <button className="button button-primary" type="button" onClick={onAdd}>
              <span aria-hidden="true">+</span> {resource("tables").phrases.add}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
