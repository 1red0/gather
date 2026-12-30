import { type Refusal, REFUSALS, type RefusalCode } from "@/shared/domain/refusals";
import { HttpError } from "@/shared/errors";
import { t } from "@/shared/i18n";

import { isNoConnection } from "./connection";

/** A refusal in the reader's language, with its values: a guest type or table type among them is translated too. */
export function refusalText({ code, values = {} }: Refusal): string {
  const shown = Object.entries(values).map(([name, value]) => [name, typeof value === "string" ? t(value) : value]);
  return t(REFUSALS[code], Object.fromEntries(shown) as Refusal["values"]);
}

/**
 * Why something failed, for the person in front of the screen: the server's
 * reason in their language, or `otherwise` when it gave none. Without internet
 * it says so first, and `advice` last.
 */
export function errorText(
  error: unknown,
  otherwise: string = t("The request could not be completed."),
  advice?: string,
): string {
  if (isNoConnection(error))
    return [t("The internet connection is missing or too weak."), otherwise, advice].filter(Boolean).join(" ");
  // A TypeError is a mistake of the app's own, in the browser's words.
  if (!(error instanceof Error) || error instanceof TypeError || !error.message) return otherwise;
  if (!(error instanceof HttpError) || !error.refusals.length) return error.message;
  // Two fields refused for the same reason say it once.
  return [...new Set(error.refusals.map(refusalText))].join("; ");
}

/** Whether the server refused for exactly this reason. */
export const failedWith = (error: unknown, code: RefusalCode): boolean =>
  error instanceof HttpError && error.refusals.some((refusal) => refusal.code === code);

/** A value of the server's refusal, when it refused for this reason. */
export function refusalValue(error: unknown, code: RefusalCode, name: string): string | number | undefined {
  if (!(error instanceof HttpError)) return undefined;
  return error.refusals.find((refusal) => refusal.code === code)?.values?.[name];
}
