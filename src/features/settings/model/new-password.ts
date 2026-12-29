import { refusalText } from "@/shared/client/error-text";
import { t } from "@/shared/i18n";

const MIN_PASSWORD = 10;

export const PASSWORD_FIELDS = ["current_password", "new_password", "repeat_password"] as const;
export type PasswordField = (typeof PASSWORD_FIELDS)[number];
export type TypedPasswords = Record<PasswordField, string>;

/** Why the typed passwords can't be saved, and the fields it is about; null when they can. */
export function passwordProblem(
  typed: TypedPasswords,
  hasPassword: boolean,
): { fields: PasswordField[]; message: string } | null {
  const needed = PASSWORD_FIELDS.filter((field) => hasPassword || field !== "current_password");
  const empty = needed.filter((field) => !typed[field]);
  if (empty.length) return { fields: empty, message: t("Fill in the fields marked in red.") };
  if (typed.new_password.length < MIN_PASSWORD)
    return { fields: ["new_password"], message: refusalText({ code: "passwordTooShort" }) };
  if (typed.new_password !== typed.repeat_password)
    return { fields: ["repeat_password"], message: t("The two new passwords are not the same.") };
  return null;
}
