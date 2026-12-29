"use client";

import type { SubmitEvent } from "react";

import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { useMarkedForm } from "@/shared/hooks/useMarkedForm";

import { PASSWORD_FIELDS, passwordProblem, type PasswordField, type TypedPasswords } from "../model/new-password";
import { WRONG_PASSWORD } from "../model/sign-in-methods";

function typedIn(form: HTMLFormElement): TypedPasswords {
  const values = new FormData(form);
  const typed = PASSWORD_FIELDS.map((field) => {
    const value = values.get(field);
    return [field, typeof value === "string" ? value : ""];
  });
  return Object.fromEntries(typed) as TypedPasswords;
}

/** The form that changes the password, or sets the first one. */
export function usePasswordForm(hasPassword: boolean, onSaved: () => void) {
  const { form, busy, error, run, mark, refuse, clear, stateOf } = useMarkedForm<PasswordField>();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const typed = typedIn(target);
    const problem = passwordProblem(typed, hasPassword);
    if (problem) return refuse(problem.message, ...problem.fields);
    clear();
    const { current_password, new_password } = typed;
    await run(async () => {
      await api("/api/auth/password", {
        method: "PUT",
        body: { ...(hasPassword && { current_password }), new_password },
      }).catch((refused: unknown) => {
        if (failedWith(refused, WRONG_PASSWORD)) mark("current_password");
        throw refused;
      });
      target.reset();
      onSaved();
    });
  }

  return { form, busy, error, save, stateOf };
}
