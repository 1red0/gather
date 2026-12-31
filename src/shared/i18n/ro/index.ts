/**
 * Romanian texts, keyed by the English text shown in the code. A text is in
 * the file of the feature that shows it, or in common.ts when several do.
 * A missing entry shows the English text; tests/app/i18n.test.ts lists the
 * missing ones, and those nothing shows any more. `{de}` adds "de " for 20
 * and more ("20 de invitați").
 */
import { accounts } from "./accounts";
import { attachments } from "./attachments";
import { calendar } from "./calendar";
import { dayPlan } from "./day-plan";
import { common } from "./common";
import { dashboard } from "./dashboard";
import { demo } from "./demo";
import { event } from "./event";
import { expenses } from "./expenses";
import { guests } from "./guests";
import { history } from "./history";
import { home } from "./home";
import { planner } from "./planner";
import { privacy } from "./privacy";
import { recordLists } from "./record-lists";
import { records } from "./records";
import { rsvp } from "./rsvp";
import { seating } from "./seating";
import { server } from "./server";
import { settings } from "./settings";
import { shared } from "./shared";
import { tasks } from "./tasks";
import { weddings } from "./weddings";

/** The texts file by file. */
export const RO_FILES: Record<string, Record<string, string>> = {
  accounts,
  attachments,
  calendar,
  dayPlan,
  common,
  dashboard,
  demo,
  event,
  expenses,
  guests,
  history,
  home,
  planner,
  privacy,
  recordLists,
  records,
  rsvp,
  seating,
  server,
  settings,
  shared,
  tasks,
  weddings,
};

export const ro: Record<string, string> = Object.fromEntries(
  Object.values(RO_FILES).flatMap((texts) => Object.entries(texts)),
);
