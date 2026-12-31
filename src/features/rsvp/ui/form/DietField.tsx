import { MAX_DIET_LENGTH } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

/** What one of those who come can't eat; the restaurant gets it with their menu. */
export const DietField = ({
  name,
  about,
  value,
  onChange,
}: {
  name: string;
  /** Whose it is, for whoever only hears the page. */
  about?: string;
  value: string;
  onChange: (diet: string) => void;
}) => (
  <label className="form-field rsvp-diet">
    <span>
      {t("Allergies or diet (optional)")}
      {about && <span className="visually-hidden">: {about}</span>}
    </span>
    <input
      type="text"
      name={name}
      autoComplete="off"
      maxLength={MAX_DIET_LENGTH}
      value={value}
      placeholder={t("e.g. gluten-free, nut allergy")}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);
