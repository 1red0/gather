/** Receipts of expenses: what is accepted, and who may see or add them. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUser } from "@/server/auth/new-accounts";
import { setReceiptAccess } from "@/server/auth/memberships";
import { getDb } from "@/server/db";
import type { ReceiptAccess } from "@/shared/domain/enums";
import { call, ok, at, cookieJar } from "../support/api";
import { signIn } from "../support/accounts";
import { PDF, MB, send, details, upload, addVenue, PAYMENT } from "./uploads";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

async function signInWith(access: ReceiptAccess, role: "editor" | "viewer" = "editor") {
  const user = { username: `helper-${access}-${role}`, password: "a helper's password" };
  const db = await getDb();
  await createUser(db, user.username, user.password, { role });
  await setReceiptAccess(db, user.username, access);
  cookieJar.clear();
  await ok("login", "POST", { body: user });
}

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("adding and opening", () => {
  it("attaches a file to an expense and to one of its payments, and serves it back", async () => {
    const venue = await addVenue([PAYMENT]);
    const contract = await upload(venue.id);
    const receipt = await upload(venue.id, { payment_id: venue.payments[0].id, file_name: "bon.pdf" });
    expect(contract).toMatchObject({
      item_table: "venues",
      item_id: venue.id,
      payment_id: null,
      file_name: "Contract sală.pdf",
      size: PDF.length,
    });
    expect(await ok("files", "GET")).toEqual([contract, receipt]);
    expect(await ok("files", "GET", { query: `item_table=attires&item_id=${venue.id}` })).toEqual([]);

    const { GET } = await import("@/app/api/v1/attachments/[id]/content/route");
    const response = await GET(new Request("http://test.local/"), {
      params: Promise.resolve({ id: String(contract.id) }),
    });
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe("inline; filename*=UTF-8''Contract%20sal%C4%83.pdf");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PDF);
  });

  it.each([
    ["image/jpeg", [0xff, 0xd8, 0xff, 0xe0]],
    ["image/png", [0x89, 0x50, 0x4e, 0x47]],
    ["image/webp", [...Buffer.from("RIFF1234WEBP")]],
    ["application/msword", [0xd0, 0xcf, 0x11, 0xe0]],
    [DOCX, [0x50, 0x4b, 0x03, 0x04]],
  ])("takes %s", async (content_type, bytes) => {
    const venue = await addVenue();
    expect((await upload(venue.id, { content_type }, Uint8Array.from(bytes))).content_type).toBe(content_type);
  });

  it("refuses other types, and a file that isn't what it says", async () => {
    const venue = await addVenue();
    expect((await call("files", "POST", { body: details(venue.id, { content_type: "text/html" }) })).status).toBe(422);
    const started = await ok("files", "POST", { body: details(venue.id) });
    await send(started.id, Buffer.from("<html>not a pdf</html>"));
    expect((await call("fileComplete", "POST", at(started.id))).status).toBe(422);
    expect(await ok("files", "GET")).toEqual([]);
    expect((await call("fileComplete", "POST", at(started.id))).status).toBe(404);
  });

  it("takes 8 MB and nothing over it, whatever size was announced", async () => {
    const venue = await addVenue();
    const full = Buffer.alloc(8 * MB);
    PDF.copy(full);
    expect((await upload(venue.id, {}, full)).size).toBe(8 * MB);
    expect((await call("files", "POST", { body: details(venue.id, { size: 8 * MB + 1 }) })).status).toBe(422);
    const started = await ok("files", "POST", { body: details(venue.id) });
    expect((await send(started.id, Buffer.alloc(8 * MB + 1))).status).toBe(413);
    expect((await call("fileComplete", "POST", at(started.id))).status).toBe(409);
  });

  it("refuses a file for an expense or payment that doesn't exist", async () => {
    const [one, other] = [await addVenue([PAYMENT]), await addVenue()];
    expect((await call("files", "POST", { body: details(999999) })).status).toBe(404);
    expect((await call("files", "POST", { body: details(other.id, { payment_id: one.payments[0].id }) })).status).toBe(
      404,
    );
  });
});

describe("permissions", () => {
  it("only the first account has them until others are given", async () => {
    expect((await ok("me", "GET")).receipts).toBe("manage");
    await createUser(await getDb(), "second", "a helper's password");
    cookieJar.clear();
    await ok("login", "POST", { body: { username: "second", password: "a helper's password" } });
    expect((await ok("me", "GET")).receipts).toBe("none");
  });

  it.each([
    ["none", "editor", 403, 403],
    ["see", "editor", 200, 403],
    ["manage", "editor", 200, 200],
    ["see", "viewer", 200, 403],
    ["manage", "viewer", 200, 403],
  ] as const)("%s, as %s", async (access, role, seeing, changing) => {
    const venue = await addVenue();
    const [kept, second] = [await upload(venue.id), await upload(venue.id)];
    const removal = await ok("file", "DELETE", at(second.id));
    await signInWith(access, role);
    expect((await call("files", "GET")).status).toBe(seeing);
    expect((await call("fileContent", "GET", at(kept.id))).status).toBe(seeing);
    expect((await call("files", "POST", { body: details(venue.id) })).status).toBe(changing);
    expect((await call("undo", "POST", at(removal.change_id))).status).toBe(changing);
    expect((await call("file", "DELETE", { ...at(second.id), query: "permanently=true" })).status).toBe(changing);
    expect((await call("file", "DELETE", at(kept.id))).status).toBe(changing);
  });

  it("needs a session", async () => {
    cookieJar.clear();
    expect((await call("files", "GET")).status).toBe(401);
    expect((await call("fileContent", "GET", at(1))).status).toBe(401);
  });

  it("the history says nothing about files to those who can't see them", async () => {
    const venue = await addVenue();
    await upload(venue.id);
    await ok("venue", "DELETE", at(venue.id));
    expect(JSON.stringify(await ok("history", "GET"))).toContain("attachments");
    await signInWith("none");
    const history = await ok("history", "GET");
    expect(JSON.stringify(history)).not.toMatch(/attachments|Contract/);
    expect(history).toHaveLength(2);
  });
});
