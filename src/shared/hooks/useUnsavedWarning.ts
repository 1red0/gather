"use client";

import { useEffect } from "react";

import { closeOnBack } from "@/shared/client/back-button";
import { t } from "@/shared/i18n";

import { useUnsaved } from "./useUnsaved";

const leavesPage = (link: Element) => link.getAttribute("target") !== "_blank" && !link.hasAttribute("download");

const mayLeave = () => window.confirm(t("Leave without saving your changes?"));

/** While there are unsaved changes, asks before leaving the page: by a link in the app, by Back, or by closing or reloading the tab. */
export function useUnsavedWarning(changed: boolean): void {
  useUnsaved(changed);
  useEffect(() => {
    if (!changed) return;
    const watching = new AbortController();
    const { signal } = watching;
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || !leavesPage(link) || mayLeave()) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("beforeunload", (event) => event.preventDefault(), { signal });
    document.addEventListener("click", onClick, { capture: true, signal });
    const stopBack = closeOnBack(() => {
      if (!mayLeave()) return;
      stop();
      window.history.back();
    });
    function stop() {
      watching.abort();
      stopBack();
    }
    return stop;
  }, [changed]);
}
