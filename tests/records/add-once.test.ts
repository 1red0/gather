/** What an open form does when a save gets no answer. */
import { afterEach, expect, it, vi } from "vitest";

import { onceAdder } from "@/features/records/model/add-once";

import { refusedWith } from "../support/api";

const PATH = "/api/v1/guests";
const ana = { name: "Ana Test" };

/** Answers one request after the other; "lost" is a connection that breaks. */
function answers(...list: Array<"lost" | [status: number, body: unknown]>) {
  const fetched = vi.fn((_path: string, _init: RequestInit) => {
    const next = list.shift();
    if (!next || next === "lost") return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve(Response.json(next[1], { status: next[0] }));
  });
  vi.stubGlobal("fetch", fetched);
  return fetched;
}

afterEach(() => vi.unstubAllGlobals());

const SAVED_BEFORE: [number, unknown] = [409, refusedWith("savedBefore", { id: 7 })];

it("finds what the lost try added, under the same form's name", async () => {
  const fetched = answers("lost", SAVED_BEFORE, [200, { id: 7, ...ana }]);
  const add = onceAdder();
  await expect(add(PATH, ana)).rejects.toThrow();
  await expect(add(PATH, ana)).resolves.toEqual({ id: 7, ...ana });
  const names = fetched.mock.calls.map(([, init]) => new Headers(init.headers).get("X-Save-Id"));
  expect(names[0]).toBeTruthy();
  expect(names[1]).toBe(names[0]);
  expect(fetched.mock.calls[2]?.[0]).toBe(`${PATH}/7`);
});

it("tells when what was added is not what the form holds now", async () => {
  answers("lost", SAVED_BEFORE);
  const add = onceAdder();
  await expect(add(PATH, ana)).rejects.toThrow();
  await expect(add(PATH, { name: "Ana Maria Test" })).resolves.toBeNull();
});

it("doesn't mind what was refused before", async () => {
  answers([422, refusedWith("phoneDigits")], "lost", SAVED_BEFORE, [200, { id: 7 }]);
  const add = onceAdder();
  await expect(add(PATH, { ...ana, phone: "1" })).rejects.toThrow();
  await expect(add(PATH, ana)).rejects.toThrow();
  await expect(add(PATH, ana)).resolves.toEqual({ id: 7 });
});
