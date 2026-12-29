import type { ComponentProps } from "react";

import { DialogField } from "./DialogField";

/** A field of a form made with `useMarkedForm`: red while it is wrong, until it is changed. */
export const MarkedField = ({
  onFix,
  ...field
}: Omit<ComponentProps<typeof DialogField>, "onChange" | "invalid"> & { invalid: boolean; onFix: () => void }) => (
  <DialogField {...field} onChange={onFix} />
);
