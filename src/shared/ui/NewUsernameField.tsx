"use client";

import { t } from "@/shared/i18n";

import { DialogField } from "./DialogField";

/** The username of an account that is being made for someone. */
export const NewUsernameField = ({
  username,
  invalid,
  onChange,
}: {
  username: string;
  invalid: boolean;
  onChange: (typed: string) => void;
}) => (
  <DialogField
    label={t("Username")}
    hint={t("Lowercase letters, digits, dot, dash or underscore. They sign in with it.")}
    name="username"
    value={username}
    autoComplete="off"
    autoCapitalize="none"
    spellCheck={false}
    invalid={invalid}
    onChange={onChange}
  />
);
