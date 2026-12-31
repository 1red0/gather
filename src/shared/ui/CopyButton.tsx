"use client";

import { useState, type RefObject } from "react";

import { copyText } from "@/shared/client/clipboard";
import { t } from "@/shared/i18n";

/** Copies `text` on the tap and says "Copied"; when the browser refuses, selects it in `source` and says how to copy it by hand. */
export function CopyButton({
  text,
  label,
  source,
  onCopied,
  quiet = false,
}: {
  text: string;
  label: string;
  /** The field that shows the text, when there is one. */
  source?: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  onCopied?: () => void;
  /** Beside a button that matters more. */
  quiet?: boolean;
}) {
  const [state, setState] = useState<"ready" | "copied" | "refused">("ready");

  async function copy() {
    const copied = await copyText(text);
    setState(copied ? "copied" : "refused");
    if (copied) return onCopied?.();
    source?.current?.focus();
    source?.current?.setSelectionRange(0, text.length);
  }

  return (
    <>
      <button className={`button ${quiet ? "button-secondary" : "button-primary"}`} type="button" onClick={copy}>
        {state === "copied" ? t("Copied") : label}
      </button>
      {state === "refused" && (
        <p className="form-error" role="alert">
          {source
            ? t("The browser didn't allow the copy. Press and hold the selected text, then choose Copy.")
            : t("The browser didn't allow the copy.")}
        </p>
      )}
    </>
  );
}
