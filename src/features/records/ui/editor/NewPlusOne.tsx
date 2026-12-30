import { useRef } from "react";
import { flushSync } from "react-dom";

import { t } from "@/shared/i18n";

import type { RecordForm } from "../../hooks/useRecordForm";
import { valueOf } from "../../model/editor/form-rules";
import type { FieldConfig } from "../../model/resource-config";
import { Control } from "./Control";
import { PersonFields, Section } from "./PersonFields";

/** A new guest's plus-one; for the bride or the groom, the other of the two. */
function PlusOneDetails({ form, facts, change }: RecordForm) {
  const isGroom = form.values.guest_type === "groom";
  const fields = (nameLabel?: string) => (
    <PersonFields nameLabel={nameLabel} values={form.plusOne} onChange={(plusOne) => change({ plusOne })} />
  );
  if (!facts.addingCouple)
    return (
      <Section title={t("Plus-one details")} about={<p>{t("They will be added as a guest and seated with you.")}</p>}>
        {fields()}
      </Section>
    );
  return (
    <Section
      title={isGroom ? t("Bride") : t("Groom")}
      about={<p>{t("The bride and groom are added together and sit at the wedding table.")}</p>}
    >
      {fields(isGroom ? t("Bride's name") : t("Groom's name"))}
    </Section>
  );
}

/** Whether a new guest brings somebody, and right under it who that is. */
export function NewPlusOne({ field, ...editor }: RecordForm & { field: FieldConfig }) {
  const { form, rules, facts, setValue } = editor;
  const place = useRef<HTMLDivElement>(null);

  function tick(brings: string | boolean) {
    flushSync(() => setValue(field.name, brings));
    if (brings) place.current?.querySelector<HTMLElement>(".partner-details input")?.focus();
  }

  return (
    <div className="plus-one-choice" ref={place}>
      <Control
        field={field}
        value={valueOf(rules, form.values, field.name)}
        onChange={tick}
        disabled={rules.locked.includes(field.name)}
      />
      {!facts.couple && (
        <small className="field-hint">
          {t("Don't know their name? Leave this unticked: the guest writes it when they answer on their RSVP link.")}
        </small>
      )}
      {facts.bringsPlusOne && <PlusOneDetails {...editor} />}
    </div>
  );
}
