import { t } from "@/shared/i18n";
import { PasswordField } from "@/shared/ui/PasswordField";

/** A password someone chooses, typed twice. */
export function ChosenPassword({
  name,
  label,
  repeatLabel,
  hint,
}: {
  name: string;
  label: string;
  repeatLabel: string;
  hint: string;
}) {
  const field = { autoComplete: "new-password", required: true };
  return (
    <>
      <PasswordField
        {...field}
        name={name}
        label={label}
        hint={hint}
        pattern=".{10,}"
        data-problem={t("At least 10 characters.")}
      />
      <PasswordField {...field} name="repeat_password" label={repeatLabel} data-repeats={name} />
    </>
  );
}
