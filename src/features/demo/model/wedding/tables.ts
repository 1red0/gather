/** The demo's tables: 1 is the couple's, 2 the parents'. */
import type { WeddingWriter } from "./writer";

export function addTables({ add, say }: WeddingWriter): void {
  add("tables", {
    table_number: 1,
    table_type: "wedding_party",
    capacity: 6,
    name: say("Mirii și nașii", "The couple"),
  });
  add("tables", { table_number: 2, table_type: "parents", capacity: 4, name: say("Părinții", "The parents") });
  for (const [number, ro, en] of [
    [3, "Familia miresei", "Bride's family"],
    [4, "Familia mirelui", "Groom's family"],
    [5, "Colegii de facultate", "University friends"],
    [6, "Colegii de la birou", "Work friends"],
    [7, "Prietenii din copilărie", "Childhood friends"],
    [8, "Vecinii", "Neighbours"],
  ] as const) {
    add("tables", { table_number: number, name: say(ro, en), ...(number === 8 && { capacity: 8 }) });
  }
}
