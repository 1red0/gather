import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  type Attachment,
  type AttachmentType,
} from "@/shared/domain/attachments";
import type { PaidTable } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import { api } from "@/shared/client/api";
import { doNothing } from "@/shared/nothing";
import { drawingOn } from "@/shared/client/canvas";
import { pageWedding } from "@/shared/client/page-wedding";

/** What the file picker offers: any photo (phones add the camera), PDF and Word. */
export const FILE_ACCEPT = "image/*,.heic,.heif,.pdf,.doc,.docx";

/** Longest side of a kept photo, in pixels: a receipt stays readable, the file small. */
const MAX_PHOTO_SIDE = 2500;
/** A JPEG, PNG or WebP this small is kept as it is. */
const SMALL_PHOTO_BYTES = 1.5 * 1024 * 1024;

const EXTENSION_TYPES: Record<string, AttachmentType> = {
  ...(Object.fromEntries(Object.entries(ATTACHMENT_TYPES).map(([type, extension]) => [extension, type])) as Record<
    string,
    AttachmentType
  >),
  jpeg: "image/jpeg",
};

const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";

/**
 * What to do with a picked file: keep it as a document, treat it as a photo,
 * or refuse it (null). Phones and Windows often leave the type empty, so the
 * name's extension counts too.
 */
export function kindOf(file: { name: string; type: string }): AttachmentType | "photo" | null {
  const extension = extensionOf(file.name);
  if (file.type === "image/svg+xml" || extension === "svg") return null;
  if (file.type.startsWith("image/") || extension === "heic" || extension === "heif") return "photo";
  const type = file.type in ATTACHMENT_TYPES ? (file.type as AttachmentType) : EXTENSION_TYPES[extension];
  if (!type) return null;
  return type.startsWith("image/") ? "photo" : type;
}

const isHeic = (file: File) => /^image\/hei[cf]/.test(file.type) || /^hei[cf]$/.test(extensionOf(file.name));

/** Opens a photo. Only Safari reads HEIC itself; elsewhere a decoder is loaded for it. */
async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (error) {
    if (!isHeic(file)) throw error;
    const { heicTo } = await import("heic-to/csp");
    return heicTo({ blob: file, type: "bitmap" });
  }
}

/** The size a photo is kept at: never enlarged, its proportions kept. */
export function fitPhoto(width: number, height: number, side = MAX_PHOTO_SIDE): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function shrinkPhoto(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(file);
  } catch {
    throw new Error(t("This photo could not be opened. Try saving it as JPEG first."));
  }
  try {
    const size = fitPhoto(bitmap.width, bitmap.height);
    const kept = file.type in ATTACHMENT_TYPES && file.size <= SMALL_PHOTO_BYTES && size.width === bitmap.width;
    if (kept) return file;
    const canvas = document.createElement("canvas");
    Object.assign(canvas, size);
    const context = drawingOn(canvas);
    // JPEG has no transparency: without this a see-through PNG turns black.
    context.fillStyle = "white";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error(t("This photo could not be opened. Try saving it as JPEG first."));
    return new File([blob], `${file.name.replace(/\.[a-z0-9]+$/i, "")}.jpg`, { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

/** Some systems don't say what a document is: then its name did. */
const withType = (file: File, type: string): File =>
  file.type === type ? file : new File([file], file.name, { type });

/** Makes a picked file ready to upload: photos converted and shrunk, everything else checked. Throws with the reason to show. */
export async function prepareFile(file: File): Promise<File> {
  const kind = kindOf(file);
  if (!kind) throw new Error(t("Only photos, PDF and Word documents can be added."));
  const ready = kind === "photo" ? await shrinkPhoto(file) : withType(file, kind);
  if (!ready.size) throw new Error(t("The file is empty"));
  if (ready.size > MAX_ATTACHMENT_BYTES) throw new Error(t("The file is larger than 8 MB"));
  return ready;
}

/** PUTs a file, telling how much of it (0-100) has been sent; fetch() can't report that. */
function sendFile(url: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const failed = () => reject(new Error(t("The upload was interrupted. Check your connection and try again.")));
    request.open("PUT", url);
    request.upload.onprogress = (event) =>
      event.lengthComputable && onProgress(Math.round((event.loaded / event.total) * 100));
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : failed());
    request.onerror = failed;
    request.onabort = failed;
    request.send(file);
  });
}

export interface FileOwner {
  item_table: PaidTable;
  item_id: number;
  payment_id: number | null;
}

/** Uploads a prepared file and attaches it. */
export async function uploadFile(
  owner: FileOwner,
  file: File,
  onProgress: (percent: number) => void = doNothing,
): Promise<Attachment> {
  const started = await api<{ id: number; upload_url: string }>("/api/v1/attachments", {
    method: "POST",
    body: { ...owner, file_name: file.name.slice(-200), content_type: file.type, size: file.size },
  });
  await sendFile(started.upload_url, file, onProgress);
  return api<Attachment>(`/api/v1/attachments/${started.id}/complete`, { method: "POST" });
}

/** Where a file opens, in the wedding of the page that links to it. */
export function fileUrl(file: Attachment): string {
  const wedding = pageWedding();
  return `/api/v1/attachments/${file.id}/content${wedding === null ? "" : `?wedding=${wedding}`}`;
}

/** "840 KB", "2,4 MB". */
export function fileSize(bytes: number, locale: string): string {
  const mb = bytes / (1024 * 1024);
  return mb < 1
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${mb.toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;
}

/**
 * The ids the server gave to payments added in a form, in the order they were
 * added there: the answer lists payments by date, but ids grow as rows are added.
 */
export function newPaymentIds(
  saved: ReadonlyArray<{ id: number }>,
  known: ReadonlyArray<number | undefined>,
): number[] {
  return saved
    .map(({ id }) => id)
    .filter((id) => !known.includes(id))
    .sort((a, b) => a - b);
}
