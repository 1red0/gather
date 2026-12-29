/** The item itself, or the key of one of the payments in the form. */
export type Slot = "item" | (string & {});

/** A file picked in the form that isn't attached yet. */
export interface Upload {
  key: string;
  slot: Slot;
  name: string;
  /** Ready to send; null while a photo is being converted. */
  file: File | null;
  status: "preparing" | "waiting" | "sending" | "failed";
  percent: number;
  error?: string;
}

export interface PaymentSlot {
  key: string;
  id?: number;
}
