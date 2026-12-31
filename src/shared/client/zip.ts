/** Several files in one, put together in the browser as they come in. */

export interface Zipping {
  /** Adds a file under its path; `isPacked` for photos and PDFs, which don't get any smaller. */
  add: (path: string, bytes: Uint8Array, isPacked?: boolean) => void;
  /** The ZIP with everything added so far. */
  finish: () => Blob;
}

/** Starts a ZIP. What makes it is loaded only when someone asks for one. */
export async function startZip(): Promise<Zipping> {
  const { Zip, ZipDeflate, ZipPassThrough } = await import("fflate");
  const parts: Uint8Array[] = [];
  const zip = new Zip((error, part) => {
    if (error) throw error;
    parts.push(part);
  });
  return {
    add(path, bytes, isPacked = false) {
      const file = isPacked ? new ZipPassThrough(path) : new ZipDeflate(path);
      zip.add(file);
      file.push(bytes, true);
    },
    finish() {
      zip.end();
      return new Blob(parts as BlobPart[], { type: "application/zip" });
    },
  };
}
