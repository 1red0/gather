import { t, tServer } from "@/shared/i18n";

/**
 * Why something failed, for the person in front of the screen: the server's
 * reason in their language, or `otherwise` when no answer came at all.
 */
export function errorText(error: unknown, otherwise: string = t("The request could not be completed.")): string {
  // `fetch` throws a TypeError, in the browser's own words, when it can't reach the server.
  if (!(error instanceof Error) || error instanceof TypeError || !error.message) return otherwise;
  return tServer(error.message);
}

/** Whether the server refused with exactly this message (always in English, see AGENTS.md). */
export const failedWith = (error: unknown, message: string): boolean =>
  error instanceof Error && error.message === message;
