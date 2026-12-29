"use client";

import type { SubmitEvent } from "react";

import { api } from "@/shared/client/api";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useMarkedForm } from "@/shared/hooks/useMarkedForm";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { MarkedField } from "@/shared/ui/MarkedField";
import { SaveButton } from "@/shared/ui/SaveButton";
import { SettingsRow } from "@/shared/ui/SettingsRow";
import { useToast } from "@/shared/ui/Toast";

interface Contact {
  name: string | null;
  email: string | null;
}

const PATH = "/api/v1/contact";

function ContactForm({ contact, onSaved }: { contact: Contact; onSaved: (contact: Contact) => void }) {
  const { form, busy, error, run, mark, refuse, clear, stateOf } = useMarkedForm<"contact_name" | "contact_email">();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = new FormData(event.currentTarget);
    const text = (name: string) => {
      const value = typed.get(name);
      return typeof value === "string" ? value.trim() : "";
    };
    const body = { name: text("contact_name"), email: text("contact_email") };
    if (!body.email) return refuse(t("Fill in the fields marked in red."), "contact_email");
    clear();
    const stored = await run(async () => onSaved(await api<Contact>(PATH, { method: "PUT", body })));
    if (!stored) mark("contact_email");
  }

  return (
    <form className="settings-form" method="post" noValidate ref={form} onSubmit={save}>
      <MarkedField
        {...stateOf("contact_name")}
        label={t("Who is responsible for the app")}
        hint={t("The full name of a person, or a company. The notice has to name someone.")}
        autoComplete="off"
        maxLength={120}
        defaultValue={contact.name ?? ""}
      />
      <MarkedField
        {...stateOf("contact_email")}
        label={t("Contact email")}
        type="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        defaultValue={contact.email ?? ""}
      />
      <SaveButton saving={busy} label={t("Save contact")} />
      <ErrorMessage error={error} />
    </form>
  );
}

/** Who runs the app, as everyone reads it in the privacy notice. Only for the master account. */
export function AppContact() {
  const showToast = useToast();
  const { data: contact, setData: setContact, error, reload } = useLoaded<Contact>(PATH);
  return (
    <SettingsRow
      id="contact"
      title={t("Contact in the privacy notice")}
      hint={t(
        "Anyone can read both in the privacy notice. A wedding's admins also see the email when they need more storage.",
      )}
    >
      <ErrorMessage error={error} onRetry={reload} />
      {contact && (
        <ContactForm
          contact={contact}
          onSaved={(saved) => {
            setContact(saved);
            showToast(t("Contact saved."));
          }}
        />
      )}
    </SettingsRow>
  );
}
