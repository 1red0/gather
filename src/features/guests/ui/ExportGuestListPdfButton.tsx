"use client";

import { useState } from "react";

import { hasGuestsToList } from "@/features/records/model/downloads";
import type { ShownGuest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { PdfButton, useMakingPdf } from "@/shared/ui/PdfButton";
import { SmallDialog } from "@/shared/ui/SmallDialog";

/** Everyone who comes with their table, or answers and phones: of everyone, or of whom the page shows now. */
type Wanted = "tables" | "answers" | "shown";

interface Lists {
  guests: ShownGuest[];
  /** Whom the page shows now, in its order. */
  shown: ShownGuest[];
}

const canPick = ({ guests, shown }: Lists): Array<{ value: Wanted; label: string }> => [
  ...(hasGuestsToList(guests)
    ? [{ value: "tables" as const, label: t("Everyone from A to Z, with their table") }]
    : []),
  { value: "answers", label: t("Everyone, with answers and phones") },
  ...(shown.length > 0 && shown.length < guests.length
    ? [
        {
          value: "shown" as const,
          label: tn(
            shown.length,
            "Only the guest I see now, with answer and phone",
            "Only the {n} guests I see now, with answers and phones",
          ),
        },
      ]
    : []),
];

function WhichList({
  lists,
  onPick,
  onClose,
}: {
  lists: Lists;
  onPick: (wanted: Wanted) => void;
  onClose: () => void;
}) {
  const options = canPick(lists);
  const [wanted, setWanted] = useState<Wanted>(
    options.at(-1)?.value === "shown" ? "shown" : (options[0]?.value ?? "answers"),
  );
  return (
    <SmallDialog title={t("What goes in the PDF?")} onClose={onClose}>
      {(close) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onPick(wanted);
            close();
          }}
        >
          <fieldset className="radio-lines">
            <legend className="visually-hidden">{t("What goes in the PDF?")}</legend>
            {options.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name="pdf-list" checked={wanted === value} onChange={() => setWanted(value)} />
                {label}
              </label>
            ))}
          </fieldset>
          <DialogActions action={t("Export PDF")} saving={false} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}

/** Downloads the guest list as a PDF, after asking which. */
export function ExportGuestListPdfButton({ guests, shown }: { guests: ShownGuest[] | null; shown: ShownGuest[] }) {
  const { busy, run } = useMakingPdf();
  const [asking, setAsking] = useState(false);

  const make = (wanted: Wanted) =>
    run(async (about) => {
      if (!guests) return;
      // Loaded on demand: the PDF library is only needed for this button.
      if (wanted === "tables") {
        const { downloadGuestListPdf } = await import("../pdf/guest-list-pdf");
        return downloadGuestListPdf({ ...about, guests });
      }
      const { downloadGuestAnswersPdf } = await import("../pdf/guest-answers-pdf");
      return downloadGuestAnswersPdf({ ...about, guests, shown: wanted === "shown" ? shown : null });
    });

  return (
    <>
      <PdfButton hasData={guests && guests.length > 0} busy={busy} onClick={() => setAsking(true)} />
      {asking && guests && (
        <WhichList lists={{ guests, shown }} onPick={(wanted) => void make(wanted)} onClose={() => setAsking(false)} />
      )}
    </>
  );
}
