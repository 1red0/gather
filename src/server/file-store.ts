import fs from "node:fs/promises";
import path from "node:path";

import { refuse } from "@/shared/errors";
import { doNothing } from "@/shared/nothing";

/*
 * Where receipt files are kept: a private Vercel Blob store when the app is
 * connected to one, otherwise a folder on this computer (development, tests).
 * Files are only ever served through the API, after its permission check.
 */

export interface FileStore {
  /** Where the browser sends a new file with PUT; null: to the API itself (see api/v1/attachments/[id]/content). */
  uploadUrl(key: string, contentType: string, maxBytes: number): Promise<string | null>;
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** The file, or null when there is none. */
  read(key: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number } | null>;
  /** Copies a file within the store, over one already there; false when there is none to copy. */
  copy(from: string, to: string, contentType: string): Promise<boolean>;
  /** Deletes files; one that is already gone is fine. */
  remove(keys: string[]): Promise<void>;
  /** Deletes everything in a folder ("weddings/…/"), whether or not the database knows about it. */
  removeFolder(folder: string): Promise<void>;
}

/** How long the browser has to start sending a file it asked to upload. */
const UPLOAD_WINDOW_MS = 15 * 60 * 1000;

/** Without its slash, "weddings/1" would also match "weddings/12"; empty, it would match everything. */
function asFolder(folder: string): string {
  if (!/[^/]\/$/.test(folder)) throw new Error("Not a folder");
  return folder;
}

const blobStore: FileStore = {
  async uploadUrl(pathname, contentType, maximumSizeInBytes) {
    const { issueSignedToken, presignUrl } = await import("@vercel/blob");
    const limits = {
      pathname,
      allowedContentTypes: [contentType],
      maximumSizeInBytes,
      validUntil: Date.now() + UPLOAD_WINDOW_MS,
    };
    const token = await issueSignedToken({ ...limits, operations: ["put"] });
    const { presignedUrl } = await presignUrl(token, {
      ...limits,
      operation: "put",
      access: "private",
      allowOverwrite: false,
      addRandomSuffix: false,
    });
    return presignedUrl;
  },
  async put(key, bytes, contentType) {
    const { put } = await import("@vercel/blob");
    await put(key, Buffer.from(bytes), {
      access: "private",
      contentType,
      allowOverwrite: true,
      addRandomSuffix: false,
    });
  },
  async read(key) {
    const { get } = await import("@vercel/blob");
    const found = await get(key, { access: "private" });
    return found?.statusCode === 200 ? { stream: found.stream, size: found.blob.size } : null;
  },
  async copy(from, to, contentType) {
    const { BlobNotFoundError, copy, head } = await import("@vercel/blob");
    try {
      await copy(from, to, { access: "private", contentType, allowOverwrite: true, addRandomSuffix: false });
      return true;
    } catch (error) {
      // Copying a missing file fails with a general error ("The specified key does not exist"), so ask for the file itself.
      const missing = await head(from).then(
        () => false,
        (reason: unknown) => reason instanceof BlobNotFoundError,
      );
      if (missing) return false;
      throw error;
    }
  },
  async remove(keys) {
    if (!keys.length) return;
    const { del } = await import("@vercel/blob");
    await del(keys);
  },
  async removeFolder(folder) {
    const { del, list } = await import("@vercel/blob");
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: asFolder(folder), ...(cursor !== undefined && { cursor }) });
      if (page.blobs.length) await del(page.blobs.map((blob) => blob.pathname));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  },
};

const DEFAULT_FOLDER = "data/attachments";

function folderStore(folder: string): FileStore {
  const root = path.resolve(/* turbopackIgnore: true */ process.cwd(), folder);
  const locate = (key: string) => {
    const file = path.resolve(root, key);
    if (!file.startsWith(root + path.sep)) throw new Error("A file key can't point outside the folder");
    return file;
  };
  return {
    uploadUrl: () => Promise.resolve(null),
    async put(key, bytes) {
      const file = locate(key);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, bytes, { mode: 0o600 });
    },
    async read(key) {
      try {
        const bytes = new Uint8Array(await fs.readFile(locate(key)));
        return { stream: new Blob([bytes]).stream(), size: bytes.length };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async copy(from, to) {
      const target = locate(to);
      await fs.mkdir(path.dirname(target), { recursive: true });
      try {
        await fs.copyFile(locate(from), target);
        return true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
        throw error;
      }
    },
    async remove(keys) {
      await Promise.all(keys.map((key) => fs.rm(locate(key), { force: true })));
    },
    async removeFolder(name) {
      await fs.rm(locate(asFolder(name)), { recursive: true, force: true });
    },
  };
}

/** A folder used as a store, e.g. the files next to a backup. */
export const openFolder = folderStore;

const hasBlobStore = (env: NodeJS.ProcessEnv) =>
  Boolean(env.BLOB_STORE_ID?.trim() || env.BLOB_READ_WRITE_TOKEN?.trim());

/** False on a Vercel deployment without a Blob store, e.g. a preview. */
export const hasFileStore = (env: NodeJS.ProcessEnv = process.env): boolean => hasBlobStore(env) || !env.VERCEL;

/**
 * The store of this server. Connecting a Blob store to the Vercel project
 * sets BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN.
 */
export function getFileStore(env: NodeJS.ProcessEnv = process.env): FileStore {
  if (hasBlobStore(env)) return blobStore;
  if (!hasFileStore(env)) throw refuse(503, "storageOff");
  return folderStore(env.ATTACHMENTS_DIR?.trim() || DEFAULT_FOLDER);
}

/** The first bytes of a file, enough to tell what it is. */
export async function firstBytes(stream: ReadableStream<Uint8Array>, count: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const out: number[] = [];
  while (out.length < count) {
    const { done, value } = await reader.read();
    if (done) break;
    out.push(...value.subarray(0, count - out.length));
  }
  await reader.cancel().catch(doNothing);
  return Uint8Array.from(out);
}
