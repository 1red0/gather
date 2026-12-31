/** Where each receipt and photo goes in the copy of the whole plan: in a folder named after what it is for. */
import type { Attachment } from "@/shared/domain/attachments";
import type { PlannerData } from "@/shared/domain/records";

import { planItems, type PlanItem } from "./plan-sheets";
import { paidTableOf } from "./resources";

const LONGEST_FOLDER = 60;

const isEdge = (letter: string) => letter === "." || letter === " ";

/** Without what Windows, a Mac or a ZIP can't have in a name, or at its ends. */
function safe(name: string): string {
  const clean = name.replace(/[\p{Cc}\s\\/:*?"<>|]+/gu, " ");
  let [start, end] = [0, clean.length];
  while (isEdge(clean.charAt(start))) start++;
  while (end > start && isEdge(clean.charAt(end - 1))) end--;
  return clean.slice(start, end);
}

/** The day of the payment a file proves goes before its name. */
function nameOf(file: Attachment, owner: PlanItem | undefined): string {
  const payment = owner?.record.payments.find(({ id }) => id === file.payment_id);
  return [payment?.paid_on, safe(file.file_name) || String(file.id)].filter(Boolean).join(" ");
}

/** "bill.pdf", then "bill (2).pdf": a second file of the same name must not replace the first. */
function onlyOne(path: string, taken: Set<string>): string {
  const dot = path.lastIndexOf(".");
  const end = dot > path.lastIndexOf("/") ? dot : path.length;
  let free = path;
  for (let copy = 2; taken.has(free.toLowerCase()); copy++) free = `${path.slice(0, end)} (${copy})${path.slice(end)}`;
  taken.add(free.toLowerCase());
  return free;
}

/** The path of every file in the ZIP, under `folder`. */
export function filePlaces(files: Attachment[], data: PlannerData, folder: string): Array<[Attachment, path: string]> {
  const owners = new Map(planItems(data).map((owner) => [`${paidTableOf(owner.list)}:${owner.record.id}`, owner]));
  const taken = new Set<string>();
  return files.map((file) => {
    const owner = owners.get(`${file.item_table}:${file.item_id}`);
    const place = [folder, safe((owner?.item ?? "").slice(0, LONGEST_FOLDER)), nameOf(file, owner)];
    return [file, onlyOne(place.filter(Boolean).join("/"), taken)];
  });
}
