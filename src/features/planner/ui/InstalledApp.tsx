"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { downloadFromApi, onFileSaved } from "@/shared/client/download";
import { errorText } from "@/shared/client/error-text";
import { inIphoneApp, isInstalledApp, onFileReady, shareFile } from "@/shared/client/installed";
import { t } from "@/shared/i18n";

import { SmallDialog } from "@/shared/ui/SmallDialog";
import { useToast } from "@/shared/ui/Toast";
import { doNothing } from "@/shared/nothing";

/** Away this long, an installed app starts over: it has no reload button, so it would go on showing old data. */
const STALE_AFTER = 30 * 60 * 1000;

/** What the planner needs to work as an installed app, besides its manifest. Shows nothing by itself. */
export function InstalledApp() {
  useServiceWorker();
  useFreshStart();
  useSavedFiles();
  return <IphoneFiles />;
}

/** Without it a phone shows its own error page when there is no internet (src/features/planner/server/service-worker.ts). */
function useServiceWorker() {
  useEffect(() => {
    // Missing outside https, and refused in some private windows: the app works the same without it.
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(doNothing);
  }, []);
}

/** Loads the page again when the app comes back after a long time, unless something typed or open would be lost. */
function useFreshStart() {
  const pathname = usePathname();
  const typed = useRef(false);
  useEffect(() => {
    typed.current = false;
  }, [pathname]);

  useEffect(() => {
    if (!isInstalledApp()) return;
    let hiddenAt = Date.now();
    const onInput = () => {
      typed.current = true;
    };
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      const busy = typed.current || document.querySelector("dialog[open], .is-pending") !== null;
      if (Date.now() - hiddenAt > STALE_AFTER && !busy && navigator.onLine) window.location.reload();
    };
    document.addEventListener("input", onInput, true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
}

/** Says that a file was downloaded and, on a phone, opens it or sends it on: phones don't show where it went. */
function useSavedFiles() {
  const showToast = useToast();
  useEffect(
    () =>
      onFileSaved(({ file, isDownload, unreadable }) => {
        const boxes = unreadable.length
          ? t("Some letters can't be printed and show as empty boxes: {words}.", { words: unreadable.join(", ") })
          : "";
        if (!isDownload) return boxes ? showToast(boxes) : undefined;
        const isPhone = window.matchMedia("(pointer: coarse)").matches;
        const said = isPhone
          ? t("Downloaded: {name}. It is in your phone's Downloads.", { name: file.name })
          : t("Downloaded: {name}.", { name: file.name });
        const canShare = isPhone && "canShare" in navigator && navigator.canShare({ files: [file] });
        showToast(
          `${said} ${boxes}`.trim(),
          false,
          canShare
            ? { label: t("Open or share"), onClick: () => shareFile(file).then(doNothing, doNothing) }
            : undefined,
        );
      }),
    [showToast],
  );
}

/** On an iPhone's Home Screen: receipts and exports go to the share sheet, as opening them would leave no way back. */
function IphoneFiles() {
  const showToast = useToast();
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => onFileReady(setFile), []);

  useEffect(() => {
    if (!inIphoneApp()) return;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href^="/api/v1/"]');
      if (!link) return;
      event.preventDefault();
      downloadFromApi(link.href).catch((error: unknown) =>
        showToast(errorText(error, t("The file could not be opened. Please try again.")), true),
      );
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [showToast]);

  if (!file) return null;
  return (
    <SmallDialog title={t("Your file is ready")} onClose={() => setFile(null)}>
      {(close) => (
        <div className="member-form">
          <p className="page-description">{file.name}</p>
          <button
            className="button button-primary"
            type="button"
            onClick={() =>
              shareFile(file)
                .then((shared) => shared && close())
                .catch(() => showToast(t("The file could not be opened. Please try again."), true))
            }
          >
            {t("Open or share")}
          </button>
        </div>
      )}
    </SmallDialog>
  );
}
