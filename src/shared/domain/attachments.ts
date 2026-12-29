/** Rules for receipts that the browser and the server share. */

/** Biggest file kept, after photos are shrunk. */
export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

/** The kinds of file kept, with the extension each is stored under. Other photos are converted to JPEG first. */
export const ATTACHMENT_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
} as const;
export type AttachmentType = keyof typeof ATTACHMENT_TYPES;

export const ATTACHMENT_TYPE_LIST = Object.keys(ATTACHMENT_TYPES) as [AttachmentType, ...AttachmentType[]];

/** A receipt as the API returns it. */
export interface Attachment {
  id: number;
  item_table: string;
  item_id: number;
  /** The payment it proves; null when it belongs to the item itself. */
  payment_id: number | null;
  file_name: string;
  content_type: AttachmentType;
  size: number;
  created_at: number;
}
