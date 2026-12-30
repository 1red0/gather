"use client";

import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import { useResource } from "@/features/records/hooks/useResource";
import type { ResourceKey } from "@/features/records/model/resource-config";
import { RecordEditor } from "@/features/records/ui/RecordEditor";
import type { ApiRecord } from "@/shared/client/api";
import type { PlannerData } from "@/shared/domain/records";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

/** What the form is open for: a record, or a new task. */
export interface Editing {
  key: ResourceKey;
  record: ApiRecord | null;
}

/** The form of what was tapped in the calendar; a new task is for `day`. */
export function CalendarEditor({
  editing: { key, record },
  data,
  day,
  onClose,
  onSaved,
}: {
  editing: Editing;
  data: PlannerData;
  day: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { canEdit } = usePlanner();
  const showToast = useToast();
  const { files, reload: reloadFiles } = useAttachments();
  const config = useResource(key);
  const fields = record
    ? config.fields
    : config.fields.map((field) => (field.name === "due_date" ? { ...field, default: day } : field));
  return (
    <RecordEditor
      config={{ ...config, fields }}
      record={record}
      records={data[key]}
      confirmedGuests={data.guests.filter((guest) => guest.rsvp_status === "yes").length}
      readOnly={!canEdit}
      onClose={onClose}
      files={files}
      onFilesChanged={reloadFiles}
      onSaved={(message, isError) => {
        showToast(message, isError);
        onSaved();
      }}
    />
  );
}
