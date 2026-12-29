import type { AttachmentType } from "@/shared/domain/attachments";

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) =>
  signature.every((byte, index) => bytes[at + index] === byte);

const ascii = (text: string) => [...new TextEncoder().encode(text)];

/** Whether a file's first bytes are those of the type it claims to be. */
export const LOOKS_LIKE: Record<AttachmentType, (bytes: Uint8Array) => boolean> = {
  "image/jpeg": (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  "image/png": (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]),
  "image/webp": (bytes) => startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8),
  "application/pdf": (bytes) => startsWith(bytes, ascii("%PDF-")),
  "application/msword": (bytes) => startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0]),
  // A .docx is a zip file.
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (bytes) =>
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]),
};
