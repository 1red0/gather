/** The Romanian keeps to what docs/guides/translations.md settled, as far as a program can tell. */
import { expect, it } from "vitest";

import { RO_FILES } from "@/shared/i18n/ro";

/** The notice is formal, and its words are Andrei's. */
const { privacy: _notice, ...APP } = RO_FILES;
/** These hold what a guest reads too, who is spoken to as "voi" when there are two. */
const FOR_GUESTS = new Set(["rsvp", "common", "guests", "server", "home"]);

const textsWith = (words: RegExp, files = Object.keys(APP)) =>
  files.flatMap((file) => Object.values(APP[file] ?? {}).filter((text) => words.test(text)));

it("writes ș and ț with a comma below, not a cedilla", () => {
  expect(textsWith(/[şţ]/i)).toEqual([]);
});

it("has one name for each thing", () => {
  expect(textsWith(/link(ul)? (RSVP|de confirmare)/i), "say: link de răspuns").toEqual([]);
  expect(
    textsWith(/\boaspe(ți|te)/i).filter((text) => !/invitați[ae]/i.test(text)),
    "say: invitați",
  ).toEqual([]);
  expect(textsWith(/^Modifică(?!\p{L})/u), "say: Editează").toEqual([]);
  expect(textsWith(/^Utilizator$/), "say: Nume de utilizator").toEqual([]);
  expect(textsWith(/scaden/i), "say: termen").toEqual([]);
  expect(textsWith(/restul de plată/i), "say: rămas de plată").toEqual([]);
});

it('says "tu" in the planner', () => {
  const planner = Object.keys(APP).filter((file) => !FOR_GUESTS.has(file));
  const formal = /(^|[^\p{L}])(vă rugăm|încercați|puteți|aveți|sunteți|doriți|alegeți|scrieți|apăsați)(?!\p{L})/iu;
  expect(textsWith(formal, planner)).toEqual([]);
});

it("writes 20 de locuri, not 20 locuri", () => {
  const counted =
    /\{\w+\} (?!\{de\})\p{L}*(locuri|invitați|persoane|minute|caractere|scaune|zile|mese|copii|fișiere|litere)(?!\p{L})/u;
  expect(textsWith(counted), "write {de} after the number").toEqual([]);
});

it("doesn't guess whether someone is a man or a woman", () => {
  expect(textsWith(/lui \{(name|a|b|other)\}|(?<!\p{L})(îl|îi) scoți/iu), "say: Răspuns: {name}").toEqual([]);
});
