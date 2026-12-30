/** What the History page says a change did, line by line. */
import { expect, it } from "vitest";

import { changeLines, type Entry, erasesGuest } from "@/features/history/model/changes";

const entry = (before: Entry["before"], after: Entry["after"]): Entry => ({
  id: 1,
  at: 0,
  actor: "ana",
  action: "update",
  entity: "guests",
  summary: "",
  before,
  after,
  undone_at: null,
});
const guest = (row: Record<string, unknown> | null) => ({ table: "guests", id: 4, row });

it("lists the fields that differ, without the app's own", () => {
  const [before, after] = [
    { id: 4, name: "Ana Test", phone: null, partner_id: null },
    { id: 4, name: "Ana Test", phone: "0700 000 000", partner_id: 5 },
  ];
  const lines = changeLines(entry([guest(before)], [guest(after)]));
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatch(/^Ana Test: .* — → 0700 000 000$/);
});

it("says who was added or removed, and that undoing an addition erases them", () => {
  const added = entry([guest(null)], [guest({ name: "Ana Test" })]);
  expect(changeLines(added)).toEqual(["Ana Test: adăugat"]);
  expect(erasesGuest(added)).toBe(true);
  const removed = entry([guest({ name: "Ana Test" })], [guest(null)]);
  expect(changeLines(removed)).toHaveLength(1);
  expect(erasesGuest(removed)).toBe(false);
});

it("names a payment by its amount and a file by its name", () => {
  const payment = { table: "payments", id: 1, row: { amount: 700, currency: "EUR" } };
  expect(changeLines(entry([], [payment]))[0]).toContain("700");
  const file = { table: "attachments", id: 2, row: { file_name: "chitanta.pdf", removed_at: null } };
  expect(changeLines(entry([{ ...file, row: { ...file.row, removed_at: 5 } }], [file]))[0]).toMatch(/^chitanta.pdf: /);
});
