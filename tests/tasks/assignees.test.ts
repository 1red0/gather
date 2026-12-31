import { describe, expect, it } from "vitest";

import { isOneOf, isSamePerson, namesIn, offeredNames, toggled, whoseTasks } from "@/features/tasks/model/assignees";

const tasks = [
  { assignee: "Ana Pop, Mihai" },
  { assignee: "nașii și mihai" },
  { assignee: "Nasii" },
  { assignee: null },
];

describe("who does a task", () => {
  it("can be several people, however they were put together", () => {
    expect(namesIn("Ana, Mihai și nașii")).toEqual(["Ana", "Mihai", "nașii"]);
    expect(namesIn("Ana & Mihai and Sandu")).toEqual(["Ana", "Mihai", "Sandu"]);
    expect(namesIn(null)).toEqual([]);
  });

  it("knows an account by its name's words, and not by a part of one", () => {
    expect(isSamePerson("Ana", "ana.pop92")).toBe(true);
    expect(isSamePerson("Ștefan Pop", "stefan")).toBe(true);
    expect(isSamePerson("Ana", "mariana")).toBe(false);
    expect(isSamePerson("Ana Pop", "mihai.pop")).toBe(false);
    expect(isSamePerson("Ana", "1234")).toBe(false);
  });

  it("narrows the list to mine, to one person's or to nobody's", () => {
    const { mine, people, nobody } = whoseTasks(tasks, "mihai92");
    const chosen = (value: string | null) => tasks.flatMap((task, at) => (isOneOf(task, value ?? "?") ? [at] : []));
    expect(chosen(mine)).toEqual([0, 1]);
    expect(chosen(nobody)).toEqual([3]);
    expect(people.map(({ name, value }) => [name, chosen(value)])).toEqual([
      ["Ana Pop", [0]],
      ["Mihai", [0, 1]],
      ["nașii", [1, 2]],
    ]);
  });

  it("offers no choice while no task has a name, nor mine when none is", () => {
    expect(whoseTasks([{ assignee: null }], "ana")).toEqual({ mine: null, people: [], nobody: null });
    expect(whoseTasks(tasks, "sandu").mine).toBeNull();
    expect(whoseTasks(tasks, null).mine).toBeNull();
  });

  it("adds a tapped name, or takes it off", () => {
    expect(toggled("", "Ana")).toBe("Ana");
    expect(toggled("Ana", "Mihai")).toBe("Ana, Mihai");
    expect(toggled("ana, Mihai", "Ana")).toBe("Mihai");
  });

  it("calls the couple what the other tasks do", () => {
    const names = { couple: ["Ana Pop", "Mihai Stan"], godparents: "Nașii", username: null };
    expect(offeredNames({ ...names, tasks: [{ assignee: "Ana" }] })).toEqual(["Ana", "Mihai Stan", "Nașii"]);
  });

  it("offers each likely name once, with the one who types when they aren't among them", () => {
    const offer = (username: string | null) =>
      offeredNames({ couple: ["Ana Pop", "Mihai"], godparents: "Nașii", tasks, username });
    expect(offer("mihai")).toEqual(["Ana Pop", "Mihai", "Nașii"]);
    expect(offer("sandu")).toEqual(["sandu", "Ana Pop", "Mihai", "Nașii"]);
    expect(offer(null)).toEqual(["Ana Pop", "Mihai", "Nașii"]);
  });
});
