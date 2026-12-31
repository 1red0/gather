import { ERASED_NAME } from "@/shared/domain/erased-guest";
import type { Currency } from "@/shared/domain/currency";
import { t, tn } from "@/shared/i18n";

import { formatAmount } from "@/shared/client/money";
import { LETTERING_NAMES, LOOK_NAMES, MATERIAL_NAMES } from "@/shared/appearance/look-names";
import { featureName } from "@/features/seating/model/room/features";
import { itemAt } from "@/shared/item-at";
import { choiceLabel } from "@/features/records/model/choices";
import { capitalize, formatDate } from "@/shared/client/format";

/**
 * History summaries are stored in English by the server (see the services);
 * these patterns show them in the current language. Anything unknown is
 * shown as stored.
 */

/** One of the plan's things: "locația „Lake house”". */
const kindNamed = (kind: string, name: string) => `${t(kind)} ${t('"{text}"', { text: name })}`;

/** 'venue "Lake house"', as the server writes it, in the current language. */
function named(what: string): string {
  const match = /^(.+?) "([\s\S]*)"$/.exec(what);
  return match ? kindNamed(itemAt(match, 1), itemAt(match, 2)) : what;
}

function verb(action: string, what: string): string {
  if (action === "Added") return t("Added {what}", { what });
  if (action === "Edited") return t("Edited {what}", { what });
  return t("Deleted {what}", { what });
}

/** Notes that hold nobody's name, translated as they are. */
const PLAIN_NOTES = [
  "left a message",
  "removed their message",
  "earlier answer: will attend",
  "earlier answer: can't attend",
  "earlier answer: will attend the ceremony only",
];

/** What else an RSVP answer said: children, who of the invitation stays home, the plus-one they named. */
function rsvpNote(note: string): string {
  if (PLAIN_NOTES.includes(note)) return t(note);
  let match = /^(\d+) (?:child|children)$/.exec(note);
  if (match) return tn(Number(match[1]), "{n} child", "{n} children");
  match = /^brings plus-one (.+)$/.exec(note);
  if (match) return t("brings plus-one {name}", { name: itemAt(match, 1) });
  match = /^removed plus-one (.+)$/.exec(note);
  if (match) return t("removed plus-one {name}", { name: itemAt(match, 1) });
  match = /^plus-one renamed to (.+)$/.exec(note);
  if (match) return t("plus-one renamed to {name}", { name: itemAt(match, 1) });
  match = /^(.+) and (.+) come together$/.exec(note);
  if (match) return t("{a} and {b} come together", { a: itemAt(match, 1), b: itemAt(match, 2) });
  match = /^(.+) can't attend$/.exec(note);
  if (match) return t("{name} can't attend", { name: itemAt(match, 1) });
  return note;
}

function rsvpReply(a: string, answer: string): string {
  if (answer === "will attend") return t("{a} replied through their RSVP link: will attend", { a });
  if (answer === "can't attend") return t("{a} replied through their RSVP link: can't attend", { a });
  return t("{a} replied through their RSVP link: will attend the ceremony only", { a });
}

/** What a look, a lettering or a material is called; one that no longer exists is shown as stored. */
const nameIn = (names: Record<string, string>, value: string) => t(names[value] ?? value);

const guestsChanged = (count: string | undefined, one: string, many: string, vars?: Record<string, string | number>) =>
  tn(Number(count), one, many, vars);

/** What was changed for several guests at once (src/features/guests/model/picked-summary.ts). */
const PICKED_PATTERNS: Array<[RegExp, (match: RegExpExecArray) => string]> = [
  [
    /^Set (RSVP|the type|the side) of (\d+) guests? to (\w+)$/,
    (m) => {
      const lists = { RSVP: "rsvp_status", "the type": "guest_type", "the side": "guest_side" } as const;
      const list = lists[m[1] as keyof typeof lists];
      return guestsChanged(m[2], "{n} guest changed: {value}", "{n} guests changed: {value}", {
        value: choiceLabel(list, itemAt(m, 3)),
      });
    },
  ],
  [
    /^Seated (\d+) guests? at table (\d+)$/,
    (m) =>
      guestsChanged(m[1], "Seated {n} guest at table {table}", "Seated {n} guests at table {table}", {
        table: itemAt(m, 2),
      }),
  ],
  [
    /^Took (\d+) guests? off their tables$/,
    (m) => guestsChanged(m[1], "Took {n} guest off their table", "Took {n} guests off their tables"),
  ],
  [
    /^(Added|Took) (\d+) guests? (?:to|off) the (church|City Hall) list$/,
    (m) => {
      const place = m[3] === "church" ? t("Church") : t("City Hall");
      return m[1] === "Added"
        ? guestsChanged(m[2], "{place}: {n} guest added", "{place}: {n} guests added", { place })
        : guestsChanged(m[2], "{place}: {n} guest taken off", "{place}: {n} guests taken off", { place });
    },
  ],
];

const PATTERNS: Array<[RegExp, (match: RegExpExecArray) => string]> = [
  ...PICKED_PATTERNS,
  [/^Edited the event details$/, () => t("Edited the event details")],
  [
    /^Moved the wedding from ([\d-]+) to ([\d-]+)$/,
    (m) =>
      t("Moved the wedding from {before} to {now}", {
        before: formatDate(itemAt(m, 1)),
        now: formatDate(itemAt(m, 2)),
      }),
  ],
  [/^Changed the guests' invitation$/, () => t("Changed the guests' invitation")],
  [/^Hid the first steps$/, () => t("Hid the first steps")],
  [/^Showed the first steps$/, () => t("Showed the first steps")],
  [/^Added (\d+) tasks?$/, (m) => tn(Number(m[1]), "Added {n} task", "Added {n} tasks")],
  [/^Changed the phone for guests' questions$/, () => t("Changed the phone for guests' questions")],
  [/^Removed the wedding budget$/, () => t("Removed the wedding budget")],
  [
    /^Set the wedding budget to ([\d.]+) (RON|EUR)$/,
    (m) => t("Set the wedding budget to {amount}", { amount: formatAmount(Number(m[1]), m[2] as Currency) }),
  ],
  [
    /^Changed the wedding colours to (\w+)$/,
    (m) =>
      t("Changed the wedding colours to {colour}", {
        colour: t(capitalize(itemAt(m, 1))).toLowerCase(),
      }),
  ],
  [
    /^Changed the app's material to (\w+)$/,
    (m) => t("Changed the app's material to {material}", { material: nameIn(MATERIAL_NAMES, itemAt(m, 1)) }),
  ],
  [
    /^Changed the (?:title|app's) lettering to ([\w-]+)$/,
    (m) => t("Changed the app's lettering to {lettering}", { lettering: nameIn(LETTERING_NAMES, itemAt(m, 1)) }),
  ],
  [
    /^Changed the app's look to ([\w-]+)$/,
    (m) => t("Changed the app's look to {look}", { look: nameIn(LOOK_NAMES, itemAt(m, 1)) }),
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
  [
    /^Added guest (.+) with plus-one (.+)$/,
    (m) => t("Added guest {a} with plus-one {b}", { a: itemAt(m, 1), b: itemAt(m, 2) }),
  ],
  [
    /^Imported (\d+) guests?$/,
    (m) => tn(Number(m[1]), "Imported {n} guest from a list", "Imported {n} guests from a list"),
  ],
  [/^Added guest (.+)$/, (m) => t("Added guest {a}", { a: itemAt(m, 1) })],
  [/^Edited guest (.+)$/, (m) => t("Edited guest {a}", { a: itemAt(m, 1) })],
  // What is left of a deletion: the guests are erased from the history.
  [/^Deleted (\d+) guests?$/, (m) => tn(Number(m[1]), "Deleted {n} guest", "Deleted {n} guests")],
  [
    /^Deleted guest (.+) and plus-one (.+)$/,
    (m) => t("Deleted guest {a} and plus-one {b}", { a: itemAt(m, 1), b: itemAt(m, 2) }),
  ],
  [/^Deleted guest (.+)$/, (m) => t("Deleted guest {a}", { a: itemAt(m, 1) })],
  [/^Paired (.+) with (.+)$/, (m) => t("Paired {a} with {b}", { a: itemAt(m, 1), b: itemAt(m, 2) })],
  [/^Unpaired (.+) from their plus-one$/, (m) => t("Unpaired {a} from their plus-one", { a: itemAt(m, 1) })],
  [
    /^Set RSVP of (.+) to (yes|no|pending)$/,
    (m) =>
      t("Set RSVP of {a} to {b}", {
        a: itemAt(m, 1),
        b: choiceLabel("rsvp_status", itemAt(m, 2)),
      }),
  ],
  [/^Removed (.+) from their table$/, (m) => t("Removed {a} from their table", { a: itemAt(m, 1) })],
  [
    /^Seated (.+) and (.+) at table (\d+)$/,
    (m) => t("Seated {a} and {b} at table {n}", { a: itemAt(m, 1), b: itemAt(m, 2), n: itemAt(m, 3) }),
  ],
  [
    /^Swapped the seats of (.+) and (.+)$/,
    (m) => t("Swapped the seats of {a} and {b}", { a: itemAt(m, 1), b: itemAt(m, 2) }),
  ],
  [/^Seated (.+) at table (\d+)$/, (m) => t("Seated {a} at table {n}", { a: itemAt(m, 1), n: itemAt(m, 2) })],
  [
    /^(.+?) replied through their RSVP link: (will attend the ceremony only|will attend|can't attend)((?:; .*)?)$/,
    (m) =>
      rsvpReply(itemAt(m, 1), itemAt(m, 2)) +
      itemAt(m, 3)
        .split("; ")
        .slice(1)
        .map((note) => `; ${rsvpNote(note)}`)
        .join(""),
  ],
  [
    /^Set the room size to ([\d.]+) × ([\d.]+) m$/,
    (m) => t("Set the room size to {width} × {length} m", { width: itemAt(m, 1), length: itemAt(m, 2) }),
  ],
  [
    /^Arranged (\d+) tables on the room plan$/,
    (m) => tn(Number(m[1]), "Arranged {n} table on the room plan", "Arranged {n} tables on the room plan"),
  ],
  [/^Cleared the table positions on the room plan$/, () => t("Cleared the table positions on the room plan")],
  [
    /^(Moved|Turned|Locked|Unlocked) table (\d+)(?: \((.*?)\))? on the room plan$/,
    (m) => {
      const table = `${t("Table {id}", { id: itemAt(m, 2) })}${m[3] ? ` (${m[3]})` : ""}`;
      if (m[1] === "Locked") return t("Locked {table} on the room plan", { table });
      if (m[1] === "Unlocked") return t("Unlocked {table} on the room plan", { table });
      return m[1] === "Moved"
        ? t("Moved {table} on the room plan", { table })
        : t("Turned {table} on the room plan", { table });
    },
  ],
  [
    /^Changed the shape of table (\d+)(?: \((.*?)\))?$/,
    (m) =>
      t("Changed the shape of {table}", {
        table: `${t("Table {id}", { id: itemAt(m, 1) })}${m[2] ? ` (${m[2]})` : ""}`,
      }),
  ],
  [
    /^(Added|Edited|Moved|Deleted) room item (\w+)(?: "([\s\S]*)")?$/,
    (m) => {
      const item = featureName({ kind: itemAt(m, 2), label: m[3] ?? null });
      if (m[1] === "Added") return t("Added {item} to the room plan", { item });
      if (m[1] === "Edited") return t("Edited {item} on the room plan", { item });
      if (m[1] === "Moved") return t("Moved {item} on the room plan", { item });
      return t("Removed {item} from the room plan", { item });
    },
  ],
  [
    /^Added (\d+) tables? with (\d+) seats each$/,
    (m) =>
      tn(Number(m[1]), "Added {n} table with {seats} seats", "Added {n} tables with {seats} seats each", {
        seats: itemAt(m, 2),
      }),
  ],
  [
    /^(Added|Edited|Deleted) table (\d+)(?: \((.*?)\))?(?:; (\d+) guests? unseated)?$/,
    (m) => {
      const table = `${t("Table {id}", { id: itemAt(m, 2) })}${m[3] ? ` (${m[3]})` : ""}`;
      const text = verb(itemAt(m, 1), table);
      return m[4] ? `${text}; ${tn(Number(m[4]), "{n} guest unseated", "{n} guests unseated")}` : text;
    },
  ],
  [
    /^(Added|Removed) file "([\s\S]*?)" (?:to|from) ((?:venue|attire|decor|entertainment|photo\/video|other expense) "[\s\S]*")$/,
    (m) =>
      m[1] === "Added"
        ? t('Added file "{name}" to {what}', { name: itemAt(m, 2), what: named(itemAt(m, 3)) })
        : t('Removed file "{name}" from {what}', { name: itemAt(m, 2), what: named(itemAt(m, 3)) }),
  ],
  [
    /^Permanently deleted file "([\s\S]*?)" from ((?:venue|attire|decor|entertainment|photo\/video|other expense) "[\s\S]*")$/,
    (m) => t('Permanently deleted file "{name}" from {what}', { name: itemAt(m, 1), what: named(itemAt(m, 2)) }),
  ],
  [
    /^(Added|Edited|Deleted) (venue|attire|decor|entertainment|photo\/video|other expense|task|moment) "([\s\S]*)"$/,
    (m) => verb(itemAt(m, 1), kindNamed(itemAt(m, 2), itemAt(m, 3))),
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
