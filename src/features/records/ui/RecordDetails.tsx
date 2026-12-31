"use client";

import type { ReactNode } from "react";

import { useFileEditing } from "@/features/attachments/hooks/useFileEditing";
import { AttachmentList } from "@/features/attachments/ui/AttachmentList";
import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import type { Attachment } from "@/shared/domain/attachments";
import { t } from "@/shared/i18n";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { emailLink, siteLink } from "../model/contact-links";
import { type ReadableLine, readableLines } from "../model/readable";
import { recordName } from "../model/record-text";
import type { ResourceConfig } from "../model/resource-config";
import { paidTableOf } from "../model/resources";
import { PhoneActions } from "./ContactLinks";
import { GuestHistory } from "./GuestHistory";

const link = (href: string | null, text: string): ReactNode =>
  href ? (
    <a href={href} {...(!href.startsWith("mailto:") && { target: "_blank", rel: "noopener noreferrer" })}>
      {text}
    </a>
  ) : (
    text
  );

/** Lines that lead somewhere. */
const LINKS: Partial<Record<string, (value: string) => ReactNode>> = {
  phone: (value) => <Phone value={value} />,
  contact_phone: (value) => <Phone value={value} />,
  contact_email: (value) => link(emailLink(value), value),
  contact_website: (value) => link(siteLink(value), value),
  map_url: (value) => link(siteLink(value), t("Open in maps")),
  link: (value) => link(siteLink(value), t("Open link")),
};

const Phone = ({ value }: { value: string }) => (
  <>
    {value}
    <PhoneActions phone={value} />
  </>
);

const Line = ({ line: { field, label, values } }: { line: ReadableLine }) => (
  <div>
    <dt>{label}</dt>
    {values.map((value, index) => (
      <dd key={index}>{LINKS[field]?.(value) ?? value}</dd>
    ))}
  </div>
);

/** The files of an expense and of its payments, for who may see them. */
function Files({ config, record, files }: { config: ResourceConfig; record: ApiRecord; files: Attachment[] }) {
  const editing = useFileEditing({
    table: paidTableOf(config.key),
    itemId: record.id,
    files,
    onChanged: () => undefined,
    onWaiting: () => undefined,
  });
  const payments = Array.isArray(record.payments) ? (record.payments as Array<{ id: number }>) : [];
  return (
    <>
      <AttachmentList editing={editing} label={t("Files")} />
      {payments.map(({ id }, index) => (
        <AttachmentList
          key={id}
          editing={editing}
          payment={{ key: String(id), id }}
          label={t("Files of payment {n}", { n: index + 1 })}
        />
      ))}
    </>
  );
}

/** One record as a card to read, for those who may only look: no form, and nothing about what isn't filled in. */
export function RecordDetails({
  config,
  record,
  files,
  onClose,
}: {
  config: ResourceConfig;
  record: ApiRecord;
  files: Attachment[];
  onClose: () => void;
}) {
  const message = plainText(record.rsvp_message);
  return (
    <SmallDialog title={recordName(record, config.columns)} className="record-details" onClose={onClose}>
      {(close) => (
        <>
          <dl className="record-lines">
            {readableLines(config, record).map((line) => (
              <Line key={line.field} line={line} />
            ))}
            {message && <Line line={{ field: "rsvp_message", label: t("Their message"), values: [message] }} />}
          </dl>
          <Files config={config} record={record} files={files} />
          <GuestHistory config={config} record={record} />
          <div className="link-dialog-actions">
            <button className="button button-primary" type="button" onClick={close}>
              {t("Close")}
            </button>
          </div>
        </>
      )}
    </SmallDialog>
  );
}
