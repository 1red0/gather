/** Adding many tables that are all alike: numbered, once, and taken back in one go. */
import { beforeEach, describe, expect, it } from "vitest";

import { demoApi } from "@/features/demo/model/demo";
import { translateSummary } from "@/features/history/model/history-text";
import { SAVE_HEADER } from "@/shared/domain/weddings";
import { setCurrentLang } from "@/shared/i18n";
import { signIn } from "../support/accounts";
import { call, ok, refusedWith } from "../support/api";
import { lastChange, undo } from "../support/history";

beforeEach(signIn);

const TABLES = { count: 3, capacity: 8 };
const tables = () => ok("tables", "GET", { query: "limit=100" });

describe("adding several tables", () => {
  it("gives them the free numbers, as one change", async () => {
    await ok("tables", "POST", { body: { table_number: 3 } });
    const { added, change_id } = await ok("severalTables", "POST", { body: TABLES });
    expect(added).toBe(3);
    expect(await tables()).toMatchObject([
      { table_number: 2, capacity: 8, table_type: "guests" },
      { table_number: 3, capacity: 10 },
      { table_number: 4, capacity: 8 },
      { table_number: 5, capacity: 8 },
    ]);
    expect(await lastChange()).toMatchObject({ id: change_id, summary: "Added 3 tables with 8 seats each" });

    expect((await undo(change_id)).status).toBe(200);
    expect(await tables()).toMatchObject([{ table_number: 3 }]);
  });

  it("refuses none, too many, and tables of a size there isn't", async () => {
    for (const wrong of [{ count: 0 }, { count: 51 }, { count: 1.5 }, { capacity: 1 }, { capacity: 16 }])
      expect((await call("severalTables", "POST", { body: { ...TABLES, ...wrong } })).status).toBe(422);
    expect(await tables()).toEqual([]);
  });

  it("adds them once when they are sent again after the answer got lost", async () => {
    const sent = { body: TABLES, headers: { [SAVE_HEADER]: "one-open-form-0001" } };
    await ok("severalTables", "POST", sent);
    const [first] = await tables();
    expect(await call("severalTables", "POST", sent)).toEqual({
      status: 409,
      body: refusedWith("savedBefore", { id: first.id }),
    });
    expect(await tables()).toHaveLength(3);
  });

  it("is told in the history in the reader's language", () => {
    setCurrentLang("ro");
    expect(translateSummary("Added 12 tables with 10 seats each")).toBe("12 mese adăugate, locuri la fiecare: 10");
    expect(translateSummary("Added 1 table with 10 seats each")).toBe("1 masă adăugată, locuri: 10");
  });

  it("works in the demo too, and is taken back", async () => {
    const demo = demoApi();
    const list = async () => (await demo("/api/v1/tables", "GET", undefined)) as Array<{ table_number: number }>;
    const before = await list();
    const answer = (await demo("/api/v1/tables/several", "POST", TABLES)) as { added: number; change_id: number };
    expect(answer.added).toBe(3);
    const after = (await list()).map(({ table_number }) => table_number);
    expect(new Set(after).size).toBe(before.length + 3);
    await demo(`/api/v1/history/${answer.change_id}/undo`, "POST", undefined);
    expect(await list()).toHaveLength(before.length);
  });
});
