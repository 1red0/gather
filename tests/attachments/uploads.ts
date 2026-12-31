/** Uploading a receipt as the browser does, and signing in with one kind of access to them. */
import { expect } from "vitest";
import { TEST_EVENT_ID } from "../support/accounts";
import { ok, at } from "../support/api";

export const PDF = Buffer.from("%PDF-1.7 a contract");
export const MB = 1024 * 1024;
/** Sends the file's bytes, as the browser does between starting and completing an upload. */
export async function send(id: number, bytes: Uint8Array) {
  const { PUT } = await import("@/app/api/v1/attachments/[id]/content/route");
  return PUT(new Request("http://test.local/", { method: "PUT", body: Buffer.from(bytes) }), {
    params: Promise.resolve({ id: String(id) }),
  });
}
export const details = (venue: number, extra: object = {}) => ({
  item_table: "venues",
  item_id: venue,
  file_name: "Contract sală.pdf",
  content_type: "application/pdf",
  size: PDF.length,
  ...extra,
});
export async function upload(venue: number, extra: object = {}, bytes: Uint8Array = PDF) {
  const started = await ok("files", "POST", { body: details(venue, { size: bytes.length, ...extra }) });
  expect(started.upload_url).toBe(`/api/v1/attachments/${started.id}/content?wedding=${TEST_EVENT_ID}`);
  expect((await send(started.id, bytes)).status).toBe(200);
  return ok("fileComplete", "POST", at(started.id));
}
export const addVenue = async (payments: object[] = []) =>
  ok("venues", "POST", {
    body: { name: "Lake house", venue_type: "restaurant", price_menu_standard: 90, payments },
  });
export const PAYMENT = { paid_on: "2026-12-01", amount: 500, currency: "RON" };
