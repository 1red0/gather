"use client";

import {
  buildChildrenReport,
  parentNames,
  type ChildrenFamily,
  type ChildrenReport,
} from "@/features/guests/model/children-report";
import { describeChildMenus, tableTitleById } from "@/features/seating/model/seating";
import { todayIso } from "@/shared/client/format";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { DownloadCsvButton } from "@/shared/ui/DownloadCsvButton";
import { MenuIcon } from "@/shared/ui/MenuIcon";
import { PanelHeading } from "@/shared/ui/Panel";
import { PdfButton, pdfEventLine } from "@/shared/ui/PdfButton";
import { itemAt } from "@/shared/item-at";

import { MixRow } from "./MixRow";

const STATUS_LABEL = { yes: "Coming", ceremony: "Ceremony only", pending: "Awaiting reply", no: "Not coming" } as const;

function Stat({ label, value, note }: { label: string; value: number; note?: string | undefined }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small className="cell-muted">{note}</small>}
    </div>
  );
}

function ChildrenStats({ report }: { report: ChildrenReport }) {
  const { coming, ceremonyOnly, awaiting, notComing, families } = report;
  return (
    <div className="children-stats">
      <Stat
        label={t("Children coming")}
        value={coming}
        note={ceremonyOnly > 0 ? t("{n} at a ceremony only", { n: ceremonyOnly }) : undefined}
      />
      <Stat label={t("Awaiting reply")} value={awaiting} />
      <Stat label={t("Not coming")} value={notComing} />
      <Stat label={t("Families with children")} value={families.length} />
    </div>
  );
}

function FamilyRow({ family, tables }: { family: ChildrenFamily; tables: SeatingTable[] }) {
  const { children, menus, parents, status, tableId } = family;
  const table = tableId === null ? t("No table") : tableTitleById(tables, tableId);
  const eaten = describeChildMenus({ ...itemAt(parents, 0), children_count: children, children_menus: menus });
  return (
    <MixRow value={children}>
      {parentNames(family)}
      <small className={`cell-muted${status === "yes" ? "" : " is-pending"}`}> · {t(STATUS_LABEL[status])}</small>
      <small className="cell-muted"> · {table}</small>
      <small className="cell-muted"> · {eaten}</small>
    </MixRow>
  );
}

/** Downloads the children report as a PDF. */
function ExportChildrenButton({
  guests,
  tables,
  hasData,
}: {
  guests: Guest[];
  tables: SeatingTable[];
  hasData: boolean;
}) {
  async function make() {
    // Loaded on demand: the PDF library is only needed for this button.
    const [{ downloadChildrenPdf }, line] = await Promise.all([
      import("@/features/guests/pdf/children-pdf"),
      pdfEventLine(),
    ]);
    await downloadChildrenPdf({ guests, tables, eventLine: line, generatedOn: todayIso() });
  }
  return <PdfButton hasData={hasData} make={make} />;
}

/** Children and their parents: counts, menus and one row per family, with the report downloads. */
export function ChildrenPanel({ guests, tables }: { guests: Guest[]; tables: SeatingTable[] }) {
  const report = buildChildrenReport(guests);
  const hasChildren = report.families.length > 0;
  return (
    <section className="insight-panel children-panel">
      <PanelHeading
        eyebrow={t("CHILDREN")}
        icon="child"
        title={t("Children and parents")}
        aside={
          <div className="panel-actions">
            <DownloadCsvButton path="/api/v1/export/children" hasData={hasChildren} />
            <ExportChildrenButton guests={guests} tables={tables} hasData={hasChildren} />
          </div>
        }
      />
      <ChildrenStats report={report} />
      <p className="menu-counts-label">{t("Menus for the children coming")}</p>
      <div className="mix-list">
        <MixRow value={report.menus.child}>
          <MenuIcon kind="standard" />
          {t("Children's standard menu")}
        </MixRow>
        <MixRow value={report.menus.vegetarian}>
          <MenuIcon kind="vegetarian" />
          {t("Children's vegetarian menu")}
        </MixRow>
      </div>
      <p className="menu-counts-label">{t("Children per invitation")}</p>
      {hasChildren ? (
        <div className="mix-list">
          {report.families.map((family) => (
            <FamilyRow key={family.key} family={family} tables={tables} />
          ))}
        </div>
      ) : (
        <p className="panel-empty">{t("No guest is bringing children.")}</p>
      )}
    </section>
  );
}
