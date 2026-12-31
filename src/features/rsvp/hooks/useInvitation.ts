import { useCallback, useRef, useState } from "react";

import { api } from "@/shared/client/api";
import type { InvitationDesign } from "@/shared/domain/enums";
import { useToastAction } from "@/shared/hooks/useAction";
import { useErrorToast, useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";

/** What is saved (GET /api/v1/invitation). */
interface Saved {
  design: InvitationDesign | null;
  names: string | null;
  message: string | null;
  /** Whom guests call with questions. */
  phone: string | null;
  suggested_names: string | null;
  event_date: string | null;
}

/** What was typed; nothing as long as it is what was saved. */
interface Typed {
  names?: string;
  message?: string;
}

const NOTHING_SAVED: Saved = {
  design: null,
  names: null,
  message: null,
  phone: null,
  suggested_names: null,
  event_date: null,
};

/** The words as they are typed, and as they would be saved. */
function wordsOf(saved: Saved, typed: Typed) {
  const names = typed.names ?? saved.names ?? saved.suggested_names ?? "";
  const message = typed.message ?? saved.message ?? "";
  const words = { names: names.trim() || null, message: message.trim() || null };
  return { names, message, words, changed: words.names !== saved.names || words.message !== saved.message };
}

/** The wedding's invitation: the couple's words, the design that was picked, and saving both. */
export function useInvitation() {
  const { data, setData: setSaved, error: loadError, reload } = useLoaded<Saved>("/api/v1/invitation");
  useErrorToast(loadError);
  const [typed, setTyped] = useState<Typed>({});
  /** The design that is open in the preview. */
  const [shown, setShown] = useState<InvitationDesign | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { busy: saving, run } = useToastAction();
  const namesField = useRef<HTMLInputElement>(null);

  const showSaved = useCallback(() => {
    setTyped({});
    reload();
  }, [reload]);
  const sayUndo = useUndoChange(showSaved);

  const { design, event_date: date, ...saved } = data ?? NOTHING_SAVED;
  const { names, message, words, changed } = wordsOf({ design, event_date: date, ...saved }, typed);

  async function save(picked: InvitationDesign | null) {
    if (picked && !words.names) {
      setShown(null);
      setError(t("Write your names, as they should stand on the invitation."));
      namesField.current?.focus();
      return;
    }
    setError(null);
    await run(async () => {
      const { change_id: changeId, ...stored } = await api<
        Pick<Saved, "design" | "names" | "message"> & { change_id: number | null }
      >("/api/v1/invitation", { method: "PUT", body: { design: picked, ...words } });
      setSaved((current) => current && { ...current, ...stored });
      setShown(null);
      if (changeId !== null) sayUndo(t("Invitation changed."), changeId);
    });
  }

  function showPhone(phone: string | null, changeId: number | null) {
    setSaved((current) => current && { ...current, phone });
    sayUndo(t("Phone saved."), changeId);
  }

  return {
    isLoaded: data !== null,
    phone: saved.phone,
    showPhone,
    design,
    date,
    names,
    message,
    words,
    /** The words matter only on an invitation. */
    changedWords: design !== null && changed,
    /** Something was typed that isn't saved, on an invitation or before one is picked. */
    hasUnsavedTyping: changed && Object.keys(typed).length > 0,
    type: (change: Typed) => setTyped((current) => ({ ...current, ...change })),
    shown,
    setShown,
    error,
    saving,
    save,
    namesField,
  };
}
