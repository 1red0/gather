"use client";

import { useEffect } from "react";

import { t } from "@/shared/i18n";

const leavesPage = (link: Element) => link.getAttribute("target") !== "_blank" && !link.hasAttribute("download");

/** While there are unsaved changes, asks before leaving the page: by a link in the app, or by closing or reloading the tab. */
export function useUnsavedWarning(changed: boolean): void {
  useEffect(() => {
    if (!changed) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || !leavesPage(link) || window.confirm(t("Leave without saving your changes?"))) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [changed]);
}
