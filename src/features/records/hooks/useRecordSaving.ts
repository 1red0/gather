"use client";

import { useRef, useState } from "react";

import type { FileEditing } from "@/features/attachments/hooks/useFileEditing";
import { namesakes } from "@/features/guests/model/namesakes";
import { listAll, type ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import type { useAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";

import { addedNames } from "../model/editor/pairing";
import { saveRecord } from "./save-record";
import { useAddOnce } from "./useAddOnce";
import type { useEditorDialog } from "./useEditorDialog";
import type { RecordForm } from "./useRecordForm";

/** Tells the page how it went, with the record when it is a new one. */
export type OnSaved = (message: string, isError?: boolean, added?: ApiRecord) => void | Promise<void>;

interface Saving {
  editor: RecordForm;
  dialog: ReturnType<typeof useEditorDialog>;
  files: FileEditing;
  /** The form closes with this. */
  onSaved: OnSaved;
  /** Something was saved, and the form stays open. */
  onChanged: () => void;
}

/** Looks once for the names this form adds among those on the guest list already. */
function useNamesakes({ subject, form }: RecordForm) {
  const looked = useRef("");
  const find = async (): Promise<string[]> => {
    const names = addedNames(subject, form);
    // The same names sent again: what is on the list by now may be this very form, saved without an answer.
    if (names.length === 0 || looked.current === names.join("\n")) return [];
    // Read again: the other half of the couple may be filling in the same list.
    const found = namesakes(names, await listAll("guests"));
    looked.current = found.length > 0 ? "" : names.join("\n");
    return found;
  };
  return { find, forget: () => (looked.current = "") };
}

/** Saves a record's form, then closes it or goes on with the next guest. */
export function useRecordSaving(action: ReturnType<typeof useAction>, saving: Saving) {
  const { editor, dialog, files, onSaved, onChanged } = saving;
  const { config, record } = editor.subject;
  const { addOnce, startOver } = useAddOnce();
  const { find: findNamesakes, forget } = useNamesakes(editor);
  /** Names on the list already, while the form asks whether to add them again. */
  const [asked, setAsked] = useState<{ names: string[]; goesOn: boolean } | null>(null);
  /** Who was just added, while the form waits for the next. */
  const [added, setAdded] = useState<string | null>(null);

  function goOn(saved: ApiRecord) {
    setAsked(null);
    setAdded(plainText(saved.name));
    startOver();
    forget();
    editor.startNext();
    dialog.startNext();
    onChanged();
  }

  async function save(goesOn: boolean) {
    const saved = await saveRecord(editor.subject, editor, addOnce);
    if (!saved)
      return onSaved(t("It was saved the first time, without your last changes. Open it again to make them."), true);
    const failed = await files.sendWaiting(saved, editor.form.payments);
    if (failed.length > 0) {
      // The record itself is saved: saving again would add it twice, so close and say what is missing.
      const names = failed.join(", ");
      return onSaved(
        t("Saved, but these files could not be added: {names}. Open it again to add them.", { names }),
        true,
      );
    }
    if (goesOn) return goOn(saved);
    return record ? onSaved(config.phrases.updated) : onSaved(config.phrases.added, false, saved);
  }

  return {
    asked,
    added,
    stopAsking: () => setAsked(null),
    /** Yes, somebody else with the same name. */
    saveAsked: () => save(asked?.goesOn ?? false),
    submit: async (form: HTMLFormElement, goesOn: boolean) => {
      if (dialog.hasWrongFields(form)) return;
      await action.run(async () => {
        const names = await findNamesakes();
        return names.length > 0 ? setAsked({ names, goesOn }) : save(goesOn);
      }, t("Could not save these details."));
    },
  };
}
