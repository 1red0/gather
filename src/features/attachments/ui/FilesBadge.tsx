"use client";

import type { Attachment } from "@/shared/domain/attachments";
import type { PaidTable } from "@/shared/domain/enums";
import { tn } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

/** A paperclip and how many files an expense has; nothing when it has none. */
export function FilesBadge({ files, table, id }: { files: Attachment[]; table: PaidTable; id: number }) {
  const count = files.filter((file) => file.item_table === table && file.item_id === id).length;
  if (!count) return null;
  const label = tn(count, "{n} file", "{n} files");
  return (
    <span className="tag files-badge" title={label}>
      <NavIcon name="paperclip" />
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{label}</span>
    </span>
  );
}
