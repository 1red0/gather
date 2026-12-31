/** A copy of the whole plan of a wedding, made in the browser: its lists as spreadsheets, and its files. */
import { api, apiResponse } from "@/shared/client/api";
import { currencyChoice } from "@/shared/client/currency";
import { saveFile } from "@/shared/client/download";
import type { EventDetails } from "@/shared/client/event-details";
import { startZip } from "@/shared/client/zip";
import type { Attachment } from "@/shared/domain/attachments";
import type { BudgetAccess, ReceiptAccess } from "@/shared/domain/enums";
import { downloadName } from "@/shared/domain/file-name";
import type { DayMoment, PlannerData } from "@/shared/domain/records";
import { HttpError } from "@/shared/errors";
import { currentLang, t } from "@/shared/i18n";

import { filePlaces } from "./file-places";
import { listCsv, paymentsCsv, suppliersCsv } from "./plan-sheets";
import { resource } from "./resources";

/** How many of the files are in, of how many. */
export interface Progress {
  done: number;
  total: number;
}

interface Access {
  receipts: ReceiptAccess;
  budget: BudgetAccess;
}

const bytesOf = async (response: Response) => new Uint8Array(await response.arrayBuffer());

/** The plan as the API gives it to this person: without the prices or the files they may not see. */
async function readPlan(wedding: number) {
  const { receipts, budget } = await api<Access>("/api/auth/me", { wedding });
  const [data, day, event, files] = await Promise.all([
    api<PlannerData>("/api/v1/overview", { wedding }),
    api<DayMoment[]>(resource("day-moments").endpoint, { wedding }),
    api<EventDetails>("/api/v1/event", { wedding }),
    receipts === "none" ? [] : api<Attachment[]>("/api/v1/attachments", { wedding }),
  ]);
  return { data, day, event, files, showsMoney: budget === "see" };
}

/** The spreadsheets the server makes, as it makes them for the pages. */
async function serverSheets(wedding: number): Promise<Array<[name: string, Uint8Array]>> {
  const query = new URLSearchParams({ lang: currentLang() }).toString();
  const sheets = [
    [t("Guests"), `guests?currency=${currencyChoice(document.cookie)}&${query}`],
    [t("Seating plan"), `seating?${query}`],
    [t("Children"), `children?${query}`],
  ] as const;
  return Promise.all(
    sheets.map(async ([name, path]) => [name, await bytesOf(await apiResponse(`/api/v1/export/${path}`, { wedding }))]),
  );
}

/** A file's bytes; null when the store has lost it, which must not cost them the rest. */
async function readFile({ id }: Attachment, wedding: number): Promise<Uint8Array | null> {
  try {
    return await bytesOf(await apiResponse(`/api/v1/attachments/${id}/content`, { wedding }));
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
}

/** Downloads it all as one ZIP. Answers with the names of the files that couldn't be read. */
export async function downloadEverything(
  wedding: { id: number; name: string },
  onProgress: (progress: Progress) => void,
): Promise<string[]> {
  const { data, day, event, files, showsMoney } = await readPlan(wedding.id);
  const zip = await startZip();
  for (const [name, sheet] of await serverSheets(wedding.id)) zip.add(`${name}.csv`, sheet);
  const sheets: Array<[name: string, csv: string] | false> = [
    [t("Tables"), listCsv("tables", data.tables)],
    [t("Vendors"), suppliersCsv(data, showsMoney)],
    showsMoney && [t("Payments"), paymentsCsv(data)],
    [t("To-do"), listCsv("tasks", data.tasks)],
    [t("Day plan"), listCsv("day-moments", day)],
  ];
  for (const sheet of sheets) if (sheet) zip.add(`${sheet[0]}.csv`, new TextEncoder().encode(sheet[1]));

  const lost: string[] = [];
  const places = filePlaces(files, data, t("Files"));
  for (const [index, [file, path]] of places.entries()) {
    onProgress({ done: index, total: places.length });
    const bytes = await readFile(file, wedding.id);
    if (bytes) zip.add(path, bytes, true);
    else lost.push(file.file_name);
  }
  const about = { lang: currentLang(), wedding: wedding.name, date: event.event_date };
  const name = downloadName(t("wedding-plan"), about, "zip");
  await saveFile(new File([zip.finish()], name, { type: "application/zip" }));
  return lost;
}
