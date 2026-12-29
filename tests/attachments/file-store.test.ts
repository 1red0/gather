/** Where the files are kept, and their backup. */
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyFiles } from "@/server/backup-files";
import { getDb } from "@/server/db";
import { copyAllData } from "@/server/db/copy";
import { getFileStore, openFolder } from "@/server/file-store";
import { ok, at } from "../support/api";
import { signIn } from "../support/accounts";
import { withBackup } from "../support/databases";
import { PDF, MB, upload, addVenue } from "./uploads";
import { sentJson } from "../support/requests";

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("a backup keeps the files, and restoring puts them back", async () => {
  const venue = await addVenue();
  const file = await upload(venue.id);
  await withBackup(async (backup, folder) => {
    await copyAllData(await getDb(), backup, "sqlite");
    const saved = openFolder(path.join(folder, "files"));
    expect(await copyFiles(backup, getFileStore(), saved)).toEqual({ copied: 1, missing: [] });

    const { storage_key } = await backup.selectFrom("attachments").select("storage_key").executeTakeFirstOrThrow();
    await getFileStore().remove([storage_key]);
    expect(await copyFiles(backup, getFileStore(), saved)).toEqual({ copied: 0, missing: [file.file_name] });
    expect(await copyFiles(backup, saved, getFileStore())).toEqual({ copied: 1, missing: [] });
    expect(await ok("fileContent", "GET", at(file.id))).toBe(PDF.toString());
  });
});

describe("the store", () => {
  it("on Vercel says when no Blob store is connected", () => {
    expect(() => getFileStore({ NODE_ENV: "production", VERCEL: "1" })).toThrow("File storage is not connected");
  });

  it("never leaves its folder", async () => {
    await expect(getFileStore().read("../test.db")).rejects.toThrow(/outside/);
  });

  it("signs a private upload address for one file, type and size on Vercel Blob", async () => {
    const scope = Buffer.from(
      JSON.stringify({
        storeId: "abc",
        pathname: "receipts/a.pdf",
        operations: ["put"],
        validUntil: Date.now() + 900_000,
      }),
    ).toString("base64url");
    const asked: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      asked.push(sentJson(init));
      return Response.json({
        delegationToken: `${scope}.sig`,
        clientSigningToken: "secret",
        validUntil: Date.now() + 900_000,
      });
    });
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_abc_secret");
    const url = new URL((await getFileStore().uploadUrl("receipts/a.pdf", "application/pdf", 8 * MB))!);
    // next.config.ts lets the browser connect to this address only.
    expect(`${url.origin}${url.pathname}`).toBe("https://vercel.com/api/blob/");
    expect(url.searchParams.get("pathname")).toBe("receipts/a.pdf");
    expect(asked[0]).toMatchObject({
      pathname: "receipts/a.pdf",
      operations: ["put"],
      allowedContentTypes: ["application/pdf"],
      maximumSizeInBytes: 8 * MB,
    });
    expect(url.href).not.toContain("secret");
  });
});
