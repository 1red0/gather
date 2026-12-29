"use client";

import type { CSSProperties } from "react";

import { locale } from "@/shared/i18n";

import { fileSize } from "../model/attachments";

export const storageSize = (bytes: number) => (bytes > 0 ? fileSize(bytes, locale()) : "0 MB");

/** How full it is, with the figures under it. */
export function StorageBar({
  used,
  total,
  figures,
}: {
  used: number;
  total: number;
  figures: Array<[label: string, bytes: number]>;
}) {
  const percent = total > 0 ? Math.min(100, (used / total) * 100) : 100;
  return (
    <>
      <div className={`cost-track${percent === 100 ? " is-full" : ""}`} aria-hidden="true">
        <span style={{ "--bar-width": `${percent}%` } as CSSProperties} />
      </div>
      <dl className="storage-figures">
        {figures.map(([label, bytes]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{storageSize(Math.max(0, bytes))}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
