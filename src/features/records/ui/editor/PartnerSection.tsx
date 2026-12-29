import type { ReactNode } from "react";

import { GuestCombobox } from "@/features/guests/ui/GuestCombobox";
import { isCouple, pairingCandidates } from "@/features/guests/model/pairs";
import { childrenOf } from "@/features/seating/model/seating";
import { MAX_CHILDREN } from "@/shared/domain/enums";
import type { Guest } from "@/shared/domain/records";
import { refusalText } from "@/shared/client/error-text";
import { t } from "@/shared/i18n";
import { useViewOnly } from "@/shared/ui/ViewOnly";

import type { RecordForm } from "../../hooks/useRecordForm";
import { guestsOf } from "../../model/editor/form-state";
import { PersonFields } from "./PersonFields";

const Section = ({ title, about, children }: { title: string; about: ReactNode; children?: ReactNode }) => (
  <section className="partner-details">
    <div className="partner-heading">
      <h3>{title}</h3>
      {about}
    </div>
    {children}
  </section>
);

/** A new guest's plus-one; for the bride or the groom, the other of the two. */
function NewPlusOne({ form, facts, change }: RecordForm) {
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

/** The other half of the couple, changed alongside. */
const OtherHalf = ({ partner, form, change }: RecordForm & { partner: Guest }) => (
  <Section title={t("Plus-one")} about={<p>{t("The bride and groom are each other's plus-one.")}</p>}>
    <PersonFields
      prefix="couple_partner_"
      nameLabel={partner.guest_type === "bride" ? t("Bride's name") : t("Groom's name")}
      values={form.coupleValues}
      onChange={(coupleValues) => change({ coupleValues })}
    >
      <p className="couple-rsvp-fixed">
        <span>RSVP</span>
        <strong>{t("Yes")}</strong>
      </p>
    </PersonFields>
  </Section>
);

function PairedWith({ guest, partner, onUnlink }: { guest: Guest; partner: Guest; onUnlink: () => void }) {
  const viewOnly = useViewOnly();
  return (
    <Section
      title={t("Plus-one")}
      about={
        <div className="pair-card">
          <p className="pair-names">
            <strong>{guest.name}</strong> {t("comes with")} <strong>{partner.name}</strong>
          </p>
          <p>{t("They sit together and share the same RSVP.")}</p>
        </div>
      }
    >
      {!viewOnly && (
        <button className="button button-secondary unlink-button" type="button" onClick={onUnlink}>
          {t("Unlink {name}", { name: partner.name })}
        </button>
      )}
    </Section>
  );
}

const PAIRING_HINT = {
  bride: "Add the groom or select the existing one.",
  groom: "Add the bride or select the existing one.",
  other: "Add a new guest or select someone already on the list.",
};
const pairingHint = ({ guest_type: type }: Guest) =>
  t(type === "bride" || type === "groom" ? PAIRING_HINT[type] : PAIRING_HINT.other);

/** Someone for a guest who comes alone: from the list, or new. */
function AddPartner({ guest, ...rest }: RecordForm & { guest: Guest }) {
  const { form, change } = rest;
  return (
    <Section
      title={t("Plus-one")}
      about={
        <p>
          {pairingHint(guest)} {t("Type and side will stay aligned with this guest.")}
        </p>
      }
    >
      <div className="partner-mode-toggle" role="radiogroup" aria-label={t("Plus-one entry method")}>
        {(["existing", "new"] as const).map((mode) => (
          <label key={mode}>
            <input
              type="radio"
              name="partner_mode"
              value={mode}
              checked={form.partnerMode === mode}
              onChange={() => change({ partnerMode: mode })}
            />
            <span>{mode === "existing" ? t("Existing guest") : t("New guest")}</span>
          </label>
        ))}
      </div>
      {form.partnerMode === "existing" ? <ExistingPartner guest={guest} {...rest} /> : <NewPartner {...rest} />}
    </Section>
  );
}

function ExistingPartner({ guest, subject, form, facts, change }: RecordForm & { guest: Guest }) {
  const children = form.childMenus.length + (facts.picked ? childrenOf(facts.picked) : 0);
  return (
    <GuestCombobox
      label={t("Plus-one")}
      guests={pairingCandidates(guest, guestsOf(subject))}
      value={form.partnerGuestId}
      onChange={(partnerGuestId) => change({ partnerGuestId })}
      hint={
        facts.picked && children > MAX_CHILDREN
          ? refusalText({ code: "tooManyChildren", values: { total: children, most: MAX_CHILDREN } })
          : t("Only guests who are not paired yet are listed.")
      }
    />
  );
}

/** Leaving the name empty saves the guest without adding anyone, so the fields are only required once started. */
function NewPartner({ form: { newPartner }, change }: RecordForm) {
  const started = Boolean(newPartner.name.trim() || newPartner.menu_type || newPartner.phone.trim());
  return (
    <PersonFields
      prefix="new_partner_"
      required={started}
      values={newPartner}
      onChange={(values) => change({ newPartner: values })}
    />
  );
}

/** Who the guest comes with, under their own fields. */
export function PartnerSection({ onUnlink, ...form }: RecordForm & { onUnlink: () => void }) {
  const viewOnly = useViewOnly();
  const { guest, partner, bringsPlusOne } = form.facts;
  if (bringsPlusOne) return <NewPlusOne {...form} />;
  if (!guest) return null;
  if (partner && isCouple(guest.guest_type)) return <OtherHalf partner={partner} {...form} />;
  if (partner) return <PairedWith guest={guest} partner={partner} onUnlink={onUnlink} />;
  return viewOnly ? null : <AddPartner guest={guest} {...form} />;
}
