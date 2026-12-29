import { ERASED_NAME } from "@/shared/domain/erased-guest";
import type { Currency } from "@/shared/domain/currency";
import type { Lettering, Look, Material } from "@/shared/domain/enums";
import { t, tn } from "@/shared/i18n";

import { formatIn } from "@/features/expenses/model/item-money";
import { LETTERING_NAMES, LOOK_NAMES, MATERIAL_NAMES } from "@/shared/appearance/look-names";
import { featureName } from "@/features/seating/model/room/features";

/**
 * History summaries are stored in English by the server (see the services);
 * these patterns show them in the current language. Anything unknown is
 * shown as stored.
 */
const ANSWERS: Record<string, string> = { yes: "Yes", no: "No", pending: "Awaiting reply" };
const KINDS: Record<string, string> = {
  venue: "venue",
  attire: "attire",
  decor: "decor",
  entertainment: "entertainment",
  "photo/video": "photo/video",
  "other expense": "other expense",
  task: "task",
};

/** 'venue "Lake house"', as the server writes it, in the current language. */
function named(what: string): string {
  const match = /^(.+?) "([\s\S]*)"$/.exec(what);
  return match && KINDS[match[1]] ? `${t(KINDS[match[1]])} ${t('"{text}"', { text: match[2] })}` : what;
}

function verb(action: string, what: string): string {
  if (action === "Added") return t("Added {what}", { what });
  if (action === "Edited") return t("Edited {what}", { what });
  return t("Deleted {what}", { what });
}

/** What else an RSVP answer said: children, who of the invitation stays home, the plus-one they named. */
function rsvpNote(note: string): string {
  let match = /^(\d+) (?:child|children)$/.exec(note);
  if (match) return tn(Number(match[1]), "{n} child", "{n} children");
  match = /^brings plus-one (.+)$/.exec(note);
  if (match) return t("brings plus-one {name}", { name: match[1] });
  match = /^removed plus-one (.+)$/.exec(note);
  if (match) return t("removed plus-one {name}", { name: match[1] });
  match = /^plus-one renamed to (.+)$/.exec(note);
  if (match) return t("plus-one renamed to {name}", { name: match[1] });
  match = /^(.+) and (.+) come together$/.exec(note);
  if (match) return t("{a} and {b} come together", { a: match[1], b: match[2] });
  match = /^(.+) can't attend$/.exec(note);
  if (match) return t("{name} can't attend", { name: match[1] });
  if (note === "left a message") return t("left a message");
  if (note === "removed their message") return t("removed their message");
  return note;
}

const PATTERNS: Array<[RegExp, (match: RegExpExecArray) => string]> = [
  [/^Edited the event details$/, () => t("Edited the event details")],
  [/^Changed the guests' invitation$/, () => t("Changed the guests' invitation")],
  [/^Removed the wedding budget$/, () => t("Removed the wedding budget")],
  [
    /^Set the wedding budget to ([\d.]+) (RON|EUR)$/,
    (m) => t("Set the wedding budget to {amount}", { amount: formatIn(Number(m[1]), m[2] as Currency) }),
  ],
  [
    /^Changed the wedding colours to (\w+)$/,
    (m) =>
      t("Changed the wedding colours to {colour}", {
        colour: t(`${m[1][0].toUpperCase()}${m[1].slice(1)}`).toLowerCase(),
      }),
  ],
  [
    /^Changed the app's material to (\w+)$/,
    (m) => t("Changed the app's material to {material}", { material: t(MATERIAL_NAMES[m[1] as Material] ?? m[1]) }),
  ],
  [
    /^Changed the (?:title|app's) lettering to ([\w-]+)$/,
    (m) =>
      t("Changed the app's lettering to {lettering}", { lettering: t(LETTERING_NAMES[m[1] as Lettering] ?? m[1]) }),
  ],
  [
    /^Changed the app's look to ([\w-]+)$/,
    (m) => t("Changed the app's look to {look}", { look: t(LOOK_NAMES[m[1] as Look] ?? m[1]) }),
  ],
  [
    /^Invited (\d+) guests? to the (church|City Hall) ceremony$/,
    (m) =>
      m[2] === "church"
        ? tn(Number(m[1]), "Invited {n} guest to the church ceremony", "Invited {n} guests to the church ceremony")
        : tn(
            Number(m[1]),
            "Invited {n} guest to the City Hall ceremony",
            "Invited {n} guests to the City Hall ceremony",
          ),
  ],
  [/^Added guest (.+) with plus-one (.+)$/, (m) => t("Added guest {a} with plus-one {b}", { a: m[1], b: m[2] })],
  [/^Added guest (.+)$/, (m) => t("Added guest {a}", { a: m[1] })],
  [/^Edited guest (.+)$/, (m) => t("Edited guest {a}", { a: m[1] })],
  // What is left of a deletion: the guests are erased from the history.
  [/^Deleted (\d+) guests?$/, (m) => tn(Number(m[1]), "Deleted {n} guest", "Deleted {n} guests")],
  [/^Deleted guest (.+) and plus-one (.+)$/, (m) => t("Deleted guest {a} and plus-one {b}", { a: m[1], b: m[2] })],
  [/^Deleted guest (.+)$/, (m) => t("Deleted guest {a}", { a: m[1] })],
  [/^Paired (.+) with (.+)$/, (m) => t("Paired {a} with {b}", { a: m[1], b: m[2] })],
  [/^Unpaired (.+) from their plus-one$/, (m) => t("Unpaired {a} from their plus-one", { a: m[1] })],
  [/^Set RSVP of (.+) to (yes|no|pending)$/, (m) => t("Set RSVP of {a} to {b}", { a: m[1], b: t(ANSWERS[m[2]]) })],
  [/^Removed (.+) from their table$/, (m) => t("Removed {a} from their table", { a: m[1] })],
  [/^Seated (.+) and (.+) at table (\d+)$/, (m) => t("Seated {a} and {b} at table {n}", { a: m[1], b: m[2], n: m[3] })],
  [/^Seated (.+) at table (\d+)$/, (m) => t("Seated {a} at table {n}", { a: m[1], n: m[2] })],
  [
    /^(.+?) replied through their RSVP link: (will attend the ceremony only|will attend|can't attend)((?:; .*)?)$/,
    (m) =>
      t(
        m[2] === "will attend"
          ? "{a} replied through their RSVP link: will attend"
          : m[2] === "will attend the ceremony only"
            ? "{a} replied through their RSVP link: will attend the ceremony only"
            : "{a} replied through their RSVP link: can't attend",
        { a: m[1] },
      ) +
      m[3]
        .split("; ")
        .slice(1)
        .map((note) => `; ${rsvpNote(note)}`)
        .join(""),
  ],
  [
    /^Set the room size to ([\d.]+) × ([\d.]+) m$/,
    (m) => t("Set the room size to {width} × {length} m", { width: m[1], length: m[2] }),
  ],
  [
    /^Arranged (\d+) tables on the room plan$/,
    (m) => tn(Number(m[1]), "Arranged {n} table on the room plan", "Arranged {n} tables on the room plan"),
  ],
  [/^Cleared the table positions on the room plan$/, () => t("Cleared the table positions on the room plan")],
  [
    /^(Moved|Turned) table (\d+)(?: \((.*?)\))? on the room plan$/,
    (m) => {
      const table = `${t("Table {id}", { id: m[2] })}${m[3] ? ` (${m[3]})` : ""}`;
      return m[1] === "Moved"
        ? t("Moved {table} on the room plan", { table })
        : t("Turned {table} on the room plan", { table });
    },
  ],
  [
    /^Changed the shape of table (\d+)(?: \((.*?)\))?$/,
    (m) => t("Changed the shape of {table}", { table: `${t("Table {id}", { id: m[1] })}${m[2] ? ` (${m[2]})` : ""}` }),
  ],
  [
    /^(Added|Edited|Moved|Deleted) room item (\w+)(?: "([\s\S]*)")?$/,
    (m) => {
      const item = featureName({ kind: m[2], label: m[3] ?? null });
      if (m[1] === "Added") return t("Added {item} to the room plan", { item });
      if (m[1] === "Edited") return t("Edited {item} on the room plan", { item });
      if (m[1] === "Moved") return t("Moved {item} on the room plan", { item });
      return t("Removed {item} from the room plan", { item });
    },
  ],
  [
    /^(Added|Edited|Deleted) table (\d+)(?: \((.*?)\))?(?:; (\d+) guests? unseated)?$/,
    (m) => {
      const table = `${t("Table {id}", { id: m[2] })}${m[3] ? ` (${m[3]})` : ""}`;
      const text = verb(m[1], table);
      return m[4] ? `${text}; ${tn(Number(m[4]), "{n} guest unseated", "{n} guests unseated")}` : text;
    },
  ],
  [
    /^(Added|Removed) file "([\s\S]*?)" (?:to|from) ((?:venue|attire|decor|entertainment|photo\/video|other expense) "[\s\S]*")$/,
    (m) =>
      m[1] === "Added"
        ? t('Added file "{name}" to {what}', { name: m[2], what: named(m[3]) })
        : t('Removed file "{name}" from {what}', { name: m[2], what: named(m[3]) }),
  ],
  [
    /^Permanently deleted file "([\s\S]*?)" from ((?:venue|attire|decor|entertainment|photo\/video|other expense) "[\s\S]*")$/,
    (m) => t('Permanently deleted file "{name}" from {what}', { name: m[1], what: named(m[2]) }),
  ],
  [
    /^(Added|Edited|Deleted) (venue|attire|decor|entertainment|photo\/video|other expense|task) "([\s\S]*)"$/,
    (m) => verb(m[1], `${t(KINDS[m[2]])} ${t('"{text}"', { text: m[3] })}`),
  ],
];

export function translateSummary(summary: string): string {
  return inLanguage(summary).replaceAll(ERASED_NAME, t(ERASED_NAME));
}

function inLanguage(summary: string): string {
  if (summary.startsWith("Undid: ")) return `${t("Reverted:")} ${inLanguage(summary.slice(7))}`;
  if (summary.startsWith("Redid: ")) return `${t("Redid:")} ${inLanguage(summary.slice(7))}`;
  for (const [pattern, render] of PATTERNS) {
    const match = pattern.exec(summary);
    if (match) return render(match);
  }
  return summary;
}
