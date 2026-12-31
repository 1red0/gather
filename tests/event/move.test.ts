/** The wedding on another date: what moves along, what the guests are told, and one undo for all of it. */
import { beforeEach, describe, expect, it } from "vitest";

import { addDays, todayInRomania } from "@/shared/domain/dates";

import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";
import { addGuest, answerLink, getGuest, linkFor, openLink } from "../support/guests";
import { EVENT, setCeremony } from "./ceremonies";

const today = todayInRomania();
const [OLD, NEW] = [addDays(today, 200), addDays(today, 230)];

const setEvent = (body: object) => ok("event", "PUT", { body: { ...EVENT, event_date: OLD, ...body } });
const move = (body: object) =>
  call("eventMove", "POST", {
    body: { ...EVENT, event_date: NEW, move_due_dates: false, ask_again: false, ...body },
  });
const addTask = async (due_date: string | null, done = false) =>
  (await ok("tasks", "POST", { body: { title: "Call", due_date, done } })).id as number;
const dueOf = async (id: number) => (await ok("task", "GET", at(id))).due_date;

beforeEach(signIn);

describe("moving the wedding", () => {
  it("takes along what is still ahead, and one undo puts all of it back", async () => {
    await setEvent({});
    const ahead = await addTask(addDays(today, 10));
    const [late, done, undated] = [await addTask(addDays(today, -5)), await addTask(OLD, true), await addTask(null)];
    const rings = await ok("otherExpenses", "POST", { body: { name: "Rings", price: 100, due_date: OLD } });
    const ana = await addGuest({ name: "Ana", rsvp_status: "yes" });
    const nasa = await addGuest({ name: "Zina", guest_type: "godparent" });

    const { body } = await move({ move_due_dates: true, ask_again: true });
    expect(body.event.event_date).toBe(NEW);
    expect(await dueOf(ahead)).toBe(addDays(today, 40));
    expect([await dueOf(late), await dueOf(done), await dueOf(undated)]).toEqual([addDays(today, -5), OLD, null]);
    expect((await ok("otherExpense", "GET", at(rings.id))).due_date).toBe(NEW);
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_status: "pending", rsvp_responded_at: null });
    expect((await getGuest(nasa.id)).rsvp_status).toBe("yes");

    await ok("undo", "POST", at(body.change_id));
    expect((await ok("event", "GET")).event_date).toBe(OLD);
    expect(await dueOf(ahead)).toBe(addDays(today, 10));
    expect((await getGuest(ana.id)).rsvp_status).toBe("yes");
  });

  it("moves the instalments still ahead with the rest, and leaves the late ones", async () => {
    await setEvent({});
    const planned = (due_on: string) => ({ due_on, amount: 40, note: null });
    const { id } = await ok("otherExpenses", "POST", {
      body: {
        name: "Rings",
        price: 100,
        planned_payments: [planned(addDays(today, -5)), planned(addDays(today, 10))],
      },
    });
    const { body } = await move({ move_due_dates: true });
    const daysOf = async () =>
      ((await ok("otherExpense", "GET", at(id))).planned_payments as Array<{ due_on: string }>).map(
        ({ due_on }) => due_on,
      );
    expect(await daysOf()).toEqual([addDays(today, -5), addDays(today, 40)]);
    await ok("undo", "POST", at(body.change_id));
    expect(await daysOf()).toEqual([addDays(today, -5), addDays(today, 10)]);
  });

  it("leaves the rest alone when nothing is ticked, and never puts a due date in the past", async () => {
    await setEvent({});
    const task = await addTask(addDays(today, 10));
    const ana = await addGuest({ name: "Ana", rsvp_status: "no" });
    await move({});
    expect(await dueOf(task)).toBe(addDays(today, 10));
    expect((await getGuest(ana.id)).rsvp_status).toBe("no");
    await move({ event_date: OLD, move_due_dates: true });
    expect(await dueOf(task)).toBe(today);
  });

  it("needs a date to move to, and saves the first one of a wedding that had none", async () => {
    expect((await move({ event_date: null })).status).toBe(422);
    expect((await move({ move_due_dates: true })).body.event.event_date).toBe(NEW);
    // The same date again moves nothing.
    const task = await addTask(NEW);
    expect((await move({ move_due_dates: true })).body.change_id).toBeNull();
    expect(await dueOf(task)).toBe(NEW);
  });
});

describe("the guests' links after a new date", () => {
  const previous = async (token: string) => (await openLink(token)).previous_date;

  it("tell the old date until each guest answers again", async () => {
    await setEvent({});
    const token = await linkFor((await addGuest({ name: "Ana" })).id);
    const other = await linkFor((await addGuest({ name: "Dan" })).id);
    await answerLink(token, { status: "yes" });
    expect(await previous(token)).toBeNull();
    await setEvent({ event_date: NEW });
    expect([await previous(token), await previous(other)]).toEqual([OLD, OLD]);
    await answerLink(token, { status: "no" });
    expect([await previous(token), await previous(other)]).toEqual([null, OLD]);
    // Ana answered for this date, so it is the one guests know when it changes again.
    await setEvent({ event_date: addDays(NEW, 7) });
    expect(await previous(token)).toBe(NEW);
  });

  it("keep the date guests knew while it is corrected, and say nothing once it is back", async () => {
    await setEvent({});
    const token = await linkFor((await addGuest({ name: "Ana" })).id);
    await setEvent({ event_date: addDays(OLD, 1) });
    await setEvent({ event_date: NEW });
    expect(await previous(token)).toBe(OLD);
    await setEvent({ event_date: null });
    expect(await previous(token)).toBeNull();
    await setEvent({});
    expect(await previous(token)).toBeNull();
  });

  it("say nothing when nobody had a link before the change", async () => {
    await setEvent({});
    const { id } = await addGuest({ name: "Ana" });
    await setEvent({ event_date: NEW });
    expect(await previous(await linkFor(id))).toBeNull();
  });

  it("show the places as they follow, even a ceremony after the party", async () => {
    await setEvent({
      event_time: "17:00",
      church_time: "15:00",
      city_hall_date: addDays(OLD, 1),
      city_hall_time: "10:00",
    });
    const { id } = await addGuest({ name: "Ana" });
    await setCeremony("church", [id]);
    await setCeremony("city_hall", [id]);
    const { places } = await openLink(await linkFor(id));
    expect((places as Array<{ kind: string }>).map(({ kind }) => kind)).toEqual(["church", "restaurant", "city_hall"]);
  });
});
