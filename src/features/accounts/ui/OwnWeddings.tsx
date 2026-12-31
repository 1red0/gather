"use client";

import { WeddingNameField } from "@/features/weddings/ui/NameDialog";
import type { OtherMember, OwnAccount } from "@/shared/domain/own-account";
import { t } from "@/shared/i18n";

import type { Settling } from "../hooks/useSettledWeddings";

type OwnWedding = OwnAccount["weddings"][number];

const DELETE = "delete";

/** That it goes for the others too, by name, and its own name typed again. */
function LostWedding({
  wedding,
  typed,
  onType,
}: {
  wedding: OwnWedding;
  typed: string;
  onType: (typed: string) => void;
}) {
  const names = wedding.members.map(({ username }) => username).join(", ");
  if (!names)
    return (
      <p className="field-hint">
        {t("Only you are in it, so it is deleted, with its guests, receipts and history. Its RSVP links stop working.")}
      </p>
    );
  return (
    <>
      <p className="inline-notice">
        {t("They lose the plan too, with its guests, receipts and history: {names}. Its RSVP links stop working.", {
          names,
        })}
      </p>
      <WeddingNameField confirming={wedding} value={typed} onChange={onType} />
    </>
  );
}

/** The members it can be left to, or that it goes for everyone. */
const HeirSelect = ({
  heirs,
  value,
  onChange,
}: {
  heirs: OtherMember[];
  value: string;
  onChange: (value: string) => void;
}) => (
  <label className="form-field">
    <span>{t("What happens to it")}</span>
    <select value={value} onChange={({ target }) => onChange(target.value)}>
      <option value="" disabled>
        {t("Choose who takes it over")}
      </option>
      {heirs.map(({ id, username }) => (
        <option key={id} value={id}>
          {t("{name} takes it over", { name: username })}
        </option>
      ))}
      <option value={DELETE}>{t("Delete it for everyone")}</option>
    </select>
  </label>
);

function OwnWeddingChoice({ wedding, settling }: { wedding: OwnWedding; settling: Settling }) {
  const { id, name, members } = wedding;
  const { to, typed } = { to: undefined, typed: undefined, ...settling.choiceFor(wedding) };
  const heirs = members.filter(({ can_take }) => can_take);
  const heir = heirs.find((member) => member.id === to);
  const chosen = typed === undefined ? String(to ?? "") : DELETE;
  return (
    <fieldset className="own-weddings">
      <legend>{name}</legend>
      {heirs.length > 0 && (
        <HeirSelect
          heirs={heirs}
          value={chosen}
          onChange={(value) => settling.choose(id, value === DELETE ? { typed: "" } : { to: Number(value) })}
        />
      )}
      {heir && (
        <p className="field-hint">
          {t("The whole plan stays. {name} looks after it from now on, as an admin.", { name: heir.username })}
        </p>
      )}
      {typed !== undefined && (
        <LostWedding wedding={wedding} typed={typed} onType={(text) => settling.choose(id, { typed: text })} />
      )}
    </fieldset>
  );
}

/** The weddings that are theirs: who takes each one over, or that it is deleted too. */
export const OwnWeddings = ({ weddings, settling }: { weddings: OwnWedding[]; settling: Settling }) =>
  weddings.map((wedding) => <OwnWeddingChoice key={wedding.id} wedding={wedding} settling={settling} />);
