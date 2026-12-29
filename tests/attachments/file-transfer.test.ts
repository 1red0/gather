/** Sending receipts: the calls made to Vercel Blob, and what the browser does with a picked file. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prepareFile, uploadFile } from "@/features/attachments/model/attachments";
import { getFileStore } from "@/server/file-store";
import { setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

const blob = vi.hoisted(() => ({
  issueSignedToken: vi.fn(),
  presignUrl: vi.fn(),
  put: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
  copy: vi.fn(),
  head: vi.fn(),
  list: vi.fn(),
  BlobNotFoundError: vi.fn(),
}));
vi.mock("@vercel/blob", () => blob);

beforeEach(() => setCurrentLang("en"));
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  setCurrentLang("ro");
});

describe("the Blob store", () => {
  const store = getFileStore({ BLOB_STORE_ID: "store_example" } as unknown as NodeJS.ProcessEnv);

  it("lets the browser send one file of the agreed type and size, privately, for a short time", async () => {
    blob.issueSignedToken.mockResolvedValue("signed");
    blob.presignUrl.mockResolvedValue({ presignedUrl: "https://vercel.com/api/blob/?x" });
    expect(await store.uploadUrl("receipts/a.pdf", "application/pdf", 1234)).toBe("https://vercel.com/api/blob/?x");
    const limits = { pathname: "receipts/a.pdf", allowedContentTypes: ["application/pdf"], maximumSizeInBytes: 1234 };
    expect(blob.issueSignedToken).toHaveBeenCalledWith(expect.objectContaining({ ...limits, operations: ["put"] }));
    expect(blob.presignUrl).toHaveBeenCalledWith(
      "signed",
      expect.objectContaining({ ...limits, access: "private", allowOverwrite: false }),
    );
    expect(itemAt(blob.presignUrl.mock.calls, 0)[1].validUntil - Date.now()).toBeLessThanOrEqual(15 * 60 * 1000);
  });

  it("writes and reads privately, and tells when a file is missing", async () => {
    await store.put("a.pdf", new Uint8Array([1, 2]), "application/pdf");
    expect(blob.put).toHaveBeenCalledWith("a.pdf", Buffer.from([1, 2]), expect.objectContaining({ access: "private" }));

    const stream = new Blob(["x"]).stream();
    blob.get.mockResolvedValueOnce({ statusCode: 200, stream, blob: { size: 1 } });
    expect(await store.read("a.pdf")).toEqual({ stream, size: 1 });
    expect(blob.get).toHaveBeenCalledWith("a.pdf", { access: "private" });
    blob.get.mockResolvedValueOnce(null);
    expect(await store.read("gone.pdf")).toBeNull();
  });

  it("deletes files, and asks nothing when there are none", async () => {
    await store.remove([]);
    expect(blob.del).not.toHaveBeenCalled();
    await store.remove(["a", "b"]);
    expect(blob.del).toHaveBeenCalledWith(["a", "b"]);
  });

  it("copies privately, and tells a missing file from a store that fails", async () => {
    expect(await store.copy("receipts/a.pdf", "weddings/1-5/a.pdf", "application/pdf")).toBe(true);
    expect(blob.copy).toHaveBeenCalledWith(
      "receipts/a.pdf",
      "weddings/1-5/a.pdf",
      expect.objectContaining({ access: "private", contentType: "application/pdf", addRandomSuffix: false }),
    );
    // What Vercel answers for a missing file: a general error, not its BlobNotFoundError.
    blob.copy.mockRejectedValueOnce(new Error("Vercel Blob: The specified key does not exist."));
    blob.head.mockRejectedValueOnce(new blob.BlobNotFoundError());
    expect(await store.copy("gone.pdf", "b.pdf", "application/pdf")).toBe(false);
    expect(blob.head).toHaveBeenCalledWith("gone.pdf");
    // The file is there, or nobody can tell: the copy's own error counts.
    for (const head of [() => Promise.resolve({ size: 1 }), () => Promise.reject(new Error("also offline"))]) {
      blob.copy.mockRejectedValueOnce(new Error("offline"));
      blob.head.mockImplementationOnce(head);
      await expect(store.copy("a.pdf", "b.pdf", "application/pdf")).rejects.toThrow(/^offline$/);
    }
  });

  it("empties a folder page by page, and nothing but a folder", async () => {
    blob.list.mockResolvedValueOnce({ blobs: [{ pathname: "weddings/1-5/a.pdf" }], hasMore: true, cursor: "next" });
    blob.list.mockResolvedValueOnce({ blobs: [{ pathname: "weddings/1-5/b.pdf" }], hasMore: false });
    await store.removeFolder("weddings/1-5/");
    expect(blob.list.mock.calls).toEqual([
      [{ prefix: "weddings/1-5/", cursor: undefined }],
      [{ prefix: "weddings/1-5/", cursor: "next" }],
    ]);
    expect(blob.del.mock.calls).toEqual([[["weddings/1-5/a.pdf"]], [["weddings/1-5/b.pdf"]]]);
    for (const name of ["", "/", "weddings/1"]) await expect(store.removeFolder(name)).rejects.toThrow("Not a folder");
    expect(blob.del).toHaveBeenCalledTimes(2);
  });
});

describe("preparing a picked file", () => {
  it("gives a document the type its name tells, and refuses what can't be kept", async () => {
    const ready = await prepareFile(new File(["x"], "contract.docx"));
    expect(ready.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    await expect(prepareFile(new File(["x"], "note.txt", { type: "text/plain" }))).rejects.toThrow(
      "Only photos, PDF and Word",
    );
    await expect(prepareFile(new File([], "a.pdf"))).rejects.toThrow("The file is empty");
    await expect(prepareFile(new File([new Uint8Array(8 * 1024 * 1024 + 1)], "a.pdf"))).rejects.toThrow(
      "larger than 8 MB",
    );
  });

  it("keeps a small photo as it is, and says when one can't be opened", async () => {
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 800, height: 600, close }));
    const photo = new File(["x"], "bon.jpg", { type: "image/jpeg" });
    expect(await prepareFile(photo)).toBe(photo);
    expect(close).toHaveBeenCalled();
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("broken")));
    await expect(prepareFile(photo)).rejects.toThrow("This photo could not be opened");
  });
});

describe("uploading", () => {
  const owner = { item_table: "venues", item_id: 1, payment_id: null } as const;
  const file = new File(["%PDF"], "a.pdf", { type: "application/pdf" });

  /** The server's answers, and a connection that ends with `outcome`. */
  function connect(outcome: number | "error") {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(`POST ${url}`);
        return Response.json(
          url.endsWith("/complete") ? { id: 7, file_name: "a.pdf" } : { id: 7, upload_url: "https://store.test/a" },
        );
      }),
    );
    vi.stubGlobal("XMLHttpRequest", function XMLHttpRequest() {
      const request = {
        status: 0,
        upload: {} as { onprogress?: (event: object) => void },
        onload: () => {},
        onerror: () => {},
        open: (method: string, url: string) => calls.push(`${method} ${url}`),
        send() {
          request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
          if (outcome === "error") return request.onerror();
          request.status = outcome;
          request.onload();
        },
      };
      return request;
    });
    return calls;
  }

  it("starts, sends the file with its progress, then attaches it", async () => {
    const calls = connect(200);
    const progress = vi.fn();
    expect(await uploadFile(owner, file, progress)).toMatchObject({ id: 7 });
    expect(calls).toEqual([
      "POST /api/v1/attachments",
      "PUT https://store.test/a",
      "POST /api/v1/attachments/7/complete",
    ]);
    expect(progress).toHaveBeenCalledWith(25);
  });

  it.each([403, "error"] as const)("doesn't attach a file that didn't arrive (%s)", async (outcome) => {
    const calls = connect(outcome);
    await expect(uploadFile(owner, file)).rejects.toThrow("The upload was interrupted");
    expect(calls).toHaveLength(2);
  });
});
