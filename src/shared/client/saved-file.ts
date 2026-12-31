import { t } from "@/shared/i18n";

/** What to say about a file that was downloaded, and whether the phone can open it or send it on: phones don't show where it went. */
export function aboutSaved(file: File): { said: string; canShare: boolean } {
  const isPhone = window.matchMedia("(pointer: coarse)").matches;
  return {
    said: isPhone
      ? t("Downloaded: {name}. It is in your phone's Downloads.", { name: file.name })
      : t("Downloaded: {name}.", { name: file.name }),
    canShare: isPhone && "canShare" in navigator && navigator.canShare({ files: [file] }),
  };
}
