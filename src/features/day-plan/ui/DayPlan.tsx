"use client";

import { useState } from "react";

import { useResource } from "@/features/records/hooks/useResource";
import { useResourceList, type ResourceList } from "@/features/records/hooks/useResourceList";
import { useRowActions } from "@/features/records/hooks/useRowActions";
import { RecordEditor } from "@/features/records/ui/RecordEditor";
import { longDate, type WeddingDates } from "@/shared/client/event-details";
import { capitalize } from "@/shared/client/format";
import type { DayMoment } from "@/shared/domain/records";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { MakePdfButton, type MakePdf } from "@/shared/ui/PdfButton";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { useToast } from "@/shared/ui/Toast";

import { dayLines, type DayLine } from "../model/day-plan";
import { DayLineRow, type MomentActions } from "./DayLineRow";

/** The day, or that it has no date yet. */
const DayTitle = ({ date }: { date: string | null }) => (
  <h2 className="day-plan-date">
    {date ? capitalize(longDate(date)) : <PlannerLink href="/event">{t("Choose the wedding date")}</PlannerLink>}
  </h2>
);

function Lines({
  lines,
  phrases,
  ...actions
}: MomentActions & { lines: DayLine[]; phrases: { empty: string; emptyHint: string } }) {
  const hasOwn = lines.some(({ moment }) => moment);
  return (
    <>
      {lines.length > 0 && (
        <ol className="day-plan">
          {lines.map((line) => (
            <DayLineRow key={line.key} line={line} {...actions} />
          ))}
        </ol>
      )}
      {!hasOwn && (
        <p className="panel-empty">
          <strong>{phrases.empty}.</strong> {phrases.emptyHint}
        </p>
      )}
    </>
  );
}

/** What is planned, or that it isn't here yet. */
function Plan({
  list,
  event,
  retry,
  ...rest
}: MomentActions & {
  list: ResourceList;
  event: { data: WeddingDates | null; error: string | null };
  retry: () => void;
  phrases: { empty: string; emptyHint: string };
}) {
  if (list.loading || !event.data) return <Loading error={list.error ?? event.error} onRetry={retry} />;
  return (
    <section className="insight-panel day-plan-panel">
      <DayTitle date={event.data.event_date} />
      <Lines lines={dayLines(list.records as DayMoment[], event.data)} {...rest} />
    </section>
  );
}

/** The wedding day hour by hour, to plan it and to share as a PDF. */
export function DayPlan() {
  const { canEdit } = usePlanner();
  const config = useResource("day-moments");
  const showToast = useToast();
  const list = useResourceList("day-moments");
  const event = useLoaded<WeddingDates>("/api/v1/event", t("Could not load the event details."));
  const { deleteRecord } = useRowActions(config, list);
  const [editing, setEditing] = useState<{ record: DayMoment | null } | null>(null);

  const make: MakePdf = async (about) => {
    if (!event.data) return;
    // Loaded on demand: the PDF library is only needed for this button.
    const { downloadDayPlanPdf } = await import("../pdf/day-plan-pdf");
    const lines = dayLines(list.records as DayMoment[], event.data);
    await downloadDayPlanPdf({ ...about, lines });
  };

  return (
    <section className="page-content" aria-labelledby="day-plan-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{config.eyebrow}</p>
          <PageTitle id="day-plan-title">{config.title}</PageTitle>
          <p className="page-description">{config.description}</p>
        </div>
        <div className="heading-actions">
          <MakePdfButton
            hasData={list.loading ? null : list.records.length > 0}
            ready={event.data !== null}
            make={make}
          />
          {canEdit && (
            <button className="button button-primary" type="button" onClick={() => setEditing({ record: null })}>
              <span aria-hidden="true">+</span> {config.phrases.add}
            </button>
          )}
        </div>
      </div>
      <Plan
        list={list}
        event={event}
        retry={() => {
          list.reload();
          event.reload();
        }}
        phrases={config.phrases}
        onOpen={(record) => setEditing({ record })}
        onDelete={({ id }) => void deleteRecord(id)}
      />
      {editing && (
        <RecordEditor
          config={config}
          record={editing.record}
          records={list.records}
          onClose={() => setEditing(null)}
          onSaved={(message, isError) => {
            setEditing(null);
            list.reload();
            showToast(message, isError);
          }}
        />
      )}
    </section>
  );
}
