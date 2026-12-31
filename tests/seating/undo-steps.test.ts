/** Taking back the changes of the seating page one by one, and doing them again. */
import { beforeEach, describe, expect, it } from "vitest";

import { demoApi } from "@/features/demo/model/demo";
import { NO_STEPS, turnedRound, withStep } from "@/features/seating/model/undo-steps";
import { signIn } from "../support/accounts";
import { ok } from "../support/api";
import { undo } from "../support/history";

beforeEach(signIn);

const first = { id: 1, message: "Masa 2 a fost mutată." };
const second = { id: 2, message: "Masa 3 a fost mutată." };

describe("the steps of the seating page", () => {
  it("go to the other side and back, under the entry that turns them round again", () => {
    const both = withStep(withStep(NO_STEPS, first), second);
    const undone = turnedRound(both, second, 3);
    expect(undone).toEqual({ done: [first], undone: [{ ...second, id: 3 }] });
    expect(turnedRound(undone, { ...second, id: 3 }, 4)).toEqual({ done: [first, { ...second, id: 4 }], undone: [] });
  });

  it("are left out when they can't be taken back, and nothing is done again after a new one", () => {
    const both = withStep(withStep(NO_STEPS, first), second);
    expect(turnedRound(both, second, null)).toEqual({ done: [first], undone: [] });
    expect(withStep(turnedRound(both, second, 3), { id: 4, message: "" }).undone).toEqual([]);
  });

  it("take back several moves in a row, and do them again", async () => {
    const table = await ok("tables", "POST", { body: {} });
    const move = async (x: number) =>
      (await ok("roomTables", "PUT", { body: { tables: [{ id: table.id, x, y: 5 }] } })).change_id as number;
    const at = async () => (await ok("tables", "GET"))[0].plan_x as number | null;
    const [one, two] = [await move(4), await move(8)];

    const { redo_id } = (await undo(two)).body;
    expect(await at()).toBe(4);
    const again = (await undo(one)).body.redo_id;
    expect(await at()).toBeNull();
    await undo(again);
    expect(await at()).toBe(4);
    await undo(redo_id);
    expect(await at()).toBe(8);
  });

  it("work in the demo too", async () => {
    const demo = demoApi();
    const added = (await demo("/api/v1/tables/several", "POST", { count: 2, capacity: 6 })) as { change_id: number };
    const count = async () => ((await demo("/api/v1/tables", "GET", undefined)) as object[]).length;
    const before = await count();
    const { redo_id } = (await demo(`/api/v1/history/${added.change_id}/undo`, "POST", undefined)) as {
      redo_id: number;
    };
    expect(await count()).toBe(before - 2);
    await demo(`/api/v1/history/${redo_id}/undo`, "POST", undefined);
    expect(await count()).toBe(before);
  });
});
