/** Who takes care of the tasks, and of the moments of the wedding day: names as people typed them, not accounts. */
import { foldText } from "@/features/guests/model/guest-search";
import type { Task } from "@/shared/domain/records";

export type Assigned = Pick<Task, "assignee">;

/** What a list of tasks can be narrowed to; the rest are names. */
const NOBODY = "nobody";
const MINE = "me:";
const PERSON = "is:";

/** The people in "Ana, Mihai și nașii". */
export const namesIn = (assignee: string | null): string[] =>
  (assignee ?? "")
    .split(/,|;|&|\+|\s(?:și|si|and)\s/i)
    .map((name) => name.trim())
    .filter(Boolean);

/** The words of a name or a username: "ana.pop92" has "ana" and "pop". */
const wordsOf = (name: string): string[] => foldText(name).match(/\p{L}+/gu) ?? [];

const hasAll = (words: string[], others: string[]) => others.length > 0 && others.every((one) => words.includes(one));

/** Whether a name is likely this account's: every word of one is in the other. */
export function isSamePerson(name: string, username: string): boolean {
  const [typed, own] = [wordsOf(name), wordsOf(username)];
  return hasAll(typed, own) || hasAll(own, typed);
}

/** Everyone who has a task, by name, each once however it was typed. */
export function everyoneIn(tasks: Assigned[]): string[] {
  const names = new Map<string, string>();
  for (const name of tasks.flatMap(({ assignee }) => namesIn(assignee)))
    if (!names.has(foldText(name))) names.set(foldText(name), name);
  return [...names.values()].sort((a, b) => a.localeCompare(b, "ro"));
}

/** What the list can be narrowed to while somebody has a task: one's own first, then each person, then nobody's. */
export function whoseTasks(tasks: Assigned[], username: string | null) {
  const people = everyoneIn(tasks);
  return {
    mine: username && people.some((name) => isSamePerson(name, username)) ? `${MINE}${username}` : null,
    people: people.map((name) => ({ value: `${PERSON}${foldText(name)}`, name })),
    nobody: people.length > 0 && tasks.some(({ assignee }) => !assignee) ? NOBODY : null,
  };
}

/** Whether a task is one of those chosen (`whoseTasks`). */
export function isOneOf({ assignee }: Assigned, chosen: string): boolean {
  if (chosen === NOBODY) return !assignee;
  const names = namesIn(assignee);
  if (chosen.startsWith(MINE)) return names.some((name) => isSamePerson(name, chosen.slice(MINE.length)));
  return names.some((name) => foldText(name) === chosen.slice(PERSON.length));
}

/** The names with one more, or without it when it was there. */
export function toggled(assignee: string, name: string): string {
  const names = namesIn(assignee);
  const without = names.filter((one) => foldText(one) !== foldText(name));
  return (without.length < names.length ? without : [...names, name]).join(", ");
}

/** Who to offer in a task's form: the couple, the godparents, whoever has other tasks, and the one who is typing. */
export function offeredNames({
  couple,
  godparents,
  tasks,
  username,
}: {
  couple: string[];
  /** What the godparents are called together. */
  godparents: string;
  tasks: Assigned[];
  username: string | null;
}): string[] {
  const used = everyoneIn(tasks);
  // The couple as they are called on the other tasks: "Ana" rather than "Ana Pop".
  const names = [...couple.map((name) => used.find((one) => isSamePerson(one, name)) ?? name), godparents];
  for (const name of used) if (!names.some((one) => foldText(one) === foldText(name))) names.push(name);
  return username && !names.some((name) => isSamePerson(name, username)) ? [username, ...names] : names;
}
