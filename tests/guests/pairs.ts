/**
 * The rules for pairing guests with a plus-one and for editing guests:
 * every combination the API refuses, and the ones it allows.
 */
import { expect } from "vitest";
import { call } from "../support/api";
import { weddingPartyTable } from "../support/guests";

export type Guest = Record<string, unknown> & { id: number; partner_id: number | null };
export async function add(name: string, extra: Record<string, unknown> = {}): Promise<Guest> {
  const result = await call("guests", "POST", {
    body: { name, guest_type: "friend", guest_side: "bride", menu_type: "standard", ...extra },
  });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}
export const get = async (id: number): Promise<Guest> =>
  (await call("guest", "GET", { params: { id: String(id) } })).body;
export const pair = (id: number, body: Record<string, unknown>) =>
  call("guestPartner", "PATCH", { params: { id: String(id) }, body });
export const edit = (id: number, body: Record<string, unknown>) =>
  call("guest", "PATCH", { params: { id: String(id) }, body });
export async function expectRefused(
  result: { status: number; body: { detail: string } },
  status: number,
  detail: string | RegExp,
) {
  expect(result.status, JSON.stringify(result.body)).toBe(status);
  expect(result.body.detail).toMatch(detail);
}
export async function couple() {
  const table = await weddingPartyTable();
  const bride = await add("Maria Pop", {
    guest_type: "bride",
    guest_side: "none",
    plus_one: true,
    partner: { name: "Ion Pop", menu_type: "standard" },
  });
  return { table, bride, groom: await get(bride.partner_id!) };
}
