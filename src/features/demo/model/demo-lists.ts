/** What the demo (demo.ts) calls each thing a visitor changes, in its history, in the words of the real one. */
import type { ApiRecord } from "@/shared/client/api";
import type { DemoTable } from "./blank-rows";
import { plainText } from "@/shared/client/format";

export interface DemoList {
  table: DemoTable;
  /** A row's name in the history. */
  describe: (row: ApiRecord) => string;
}

/** The lists that are plain rows, by their part of the address. */
export const LISTS = {
  guests: { table: "guests", describe: (row) => `guest ${plainText(row.name)}` },
  tables: {
    table: "tables",
    describe: (row) => `table ${plainText(row.table_number)}${row.name ? ` (${plainText(row.name)})` : ""}`,
  },
  venues: { table: "venues", describe: (row) => `venue "${plainText(row.name)}"` },
  attires: {
    table: "attires",
    describe: (row) =>
      `attire "${plainText(row.description) || `${plainText(row.attire_category)} (${plainText(row.attire_type)})`}"`,
  },
  decorations: { table: "decorations", describe: (row) => `decor "${plainText(row.name || row.decoration_type)}"` },
  entertainments: {
    table: "entertainments",
    describe: (row) => `entertainment "${plainText(row.description || row.type)}"`,
  },
  "photo-videos": {
    table: "photo_videos",
    describe: (row) => `photo/video "${plainText(row.description) || plainText(row.type).replace("_", " ")}"`,
  },
  "other-expenses": {
    table: "other_expenses",
    describe: (row) => `other expense "${plainText(row.name || row.category)}"`,
  },
  tasks: { table: "tasks", describe: (row) => `task "${plainText(row.title)}"` },
  "day-moments": { table: "day_moments", describe: (row) => `moment "${plainText(row.title)}"` },
} satisfies Record<string, DemoList>;

/** The list an address names; undefined for one that is no plain list. */
export const listNamed = (name: string): DemoList | undefined => (LISTS as Record<string, DemoList>)[name];

export const describeFeature = (row: ApiRecord) =>
  `room item ${plainText(row.kind)}${row.label ? ` "${plainText(row.label)}"` : ""}`;

/** The wedding's settings that are one word each, and what their history entry says. */
export const CHOICES: Record<string, string> = {
  palette: "Changed the wedding colours to",
  look: "Changed the app's look to",
  lettering: "Changed the app's lettering to",
  material: "Changed the app's material to",
};
