/**
 * Stands in for the API while a visitor tries the app (/demo): it answers the
 * planner's requests from an invented wedding kept in the page's memory, with
 * the rules a visitor can run into. Nothing is sent or stored; reloading the
 * page starts over.
 */
import { shownLettering, shownLook, shownMaterial, shownPalette } from "@/shared/appearance/theme";
import type { ApiStandIn } from "@/shared/client/api";
import { currentLang, t } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import { answer } from "./answers";
import { demoWedding } from "./demo-wedding";
import { makeFirstChanges } from "./first-changes";
import { DEMO_USERNAME, newStore, type DemoStore, type Values } from "./store";

/** The account the demo is seen as. */
const demoAccount = () => ({
  username: DEMO_USERNAME,
  email: "demo@example.com",
  role: "editor",
  receipts: "none",
  budget: "see",
  wedding: { id: 1, name: t("Ana & Mihai (demo)") },
  weddings: 1,
});

/** What was picked on the home page. */
const pickedLook = () => ({
  palette: shownPalette(),
  look: shownLook(),
  lettering: shownLettering(),
  material: shownMaterial(),
});

function startDemo(): DemoStore {
  const store = newStore(demoWedding(currentLang()));
  Object.assign(itemAt(store.rows.event_details, 0), pickedLook());
  makeFirstChanges(store);
  return store;
}

function answerTo(store: DemoStore, path: string, method: string, body: unknown): unknown {
  const { pathname, searchParams: query } = new URL(path, "https://demo.invalid");
  const [part, ...rest] = pathname.split("/").slice(2);
  if (part === "auth") return rest[0] === "me" ? demoAccount() : null;
  const [list = "", key, detail] = rest;
  // A copy, as from a server: a screen may change what it was given.
  return structuredClone(answer(store, { method, list, key, part: detail, query, body: (body ?? {}) as Values }));
}

/** A new invented wedding, and what answers for it: later, as a server does, a refusal too. */
export function demoApi(): ApiStandIn {
  const store = startDemo();
  return (path, method, body) => Promise.resolve().then(() => answerTo(store, path, method, body));
}
