import type { FileEditing } from "@/features/attachments/hooks/useFileEditing";
import { paidDraft } from "@/features/expenses/model/payment-drafts";
import { drinksPrice } from "@/features/expenses/model/restaurant-prices";
import { currencyOf } from "@/features/expenses/model/item-money";
import { DrinksComparison } from "@/features/expenses/ui/DrinksComparison";
import { FeesEditor } from "@/features/expenses/ui/FeesEditor";
import { PaymentsEditor } from "@/features/expenses/ui/PaymentsEditor";
import { PlannedEditor } from "@/features/expenses/ui/PlannedEditor";
import { RateEditor } from "@/features/expenses/ui/RateEditor";
import { ChildrenPicker } from "@/features/guests/ui/ChildrenPicker";
import { childrenOf } from "@/features/seating/model/seating";
import { AssigneeNames } from "@/features/tasks/ui/AssigneeField";
import { plainText } from "@/shared/client/format";
import { MAX_CHILDREN } from "@/shared/domain/enums";
import type { Task } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { useViewOnly } from "@/shared/ui/ViewOnly";

import type { RecordForm } from "../../hooks/useRecordForm";
import { valueOf } from "../../model/editor/form-rules";
import { fieldsOf } from "../../model/editor/form-state";
import { CEREMONY_FIELDS } from "../../model/editor/guest-rules";
import { withAmounts } from "../../model/editor/values";
import type { FieldConfig } from "../../model/resource-config";
import { PhoneActions } from "../ContactLinks";
import { Control } from "./Control";
import { CurrencyChange } from "./CurrencyChange";
import { NewPlusOne } from "./NewPlusOne";

export interface EditorFieldProps extends RecordForm {
  field: FieldConfig;
  files: FileEditing;
  /** Guests who replied yes, for a venue's real drinks price per person. */
  confirmedGuests: number;
}

/** A field with nothing special about it. */
const PlainField = ({ field, form, rules, setValue }: EditorFieldProps) => (
  <Control
    field={field}
    value={valueOf(rules, form.values, field.name)}
    onChange={(value) => setValue(field.name, value)}
    choices={rules.choices[field.name]}
    disabled={rules.locked.includes(field.name)}
    currency={field.money ? currencyOf(form.values) : "RON"}
    emptyLabel={field.name === "table_id" ? t("No table assigned") : undefined}
  />
);

/** The item's currency, and what to do about amounts typed in the other one. */
const CurrencyField = (props: EditorFieldProps) => (
  <>
    <PlainField {...props} />
    <CurrencyChange {...props} />
  </>
);

/** A phone number, with a way to call or write to it. */
const Phone = (props: EditorFieldProps) => (
  <div className="phone-field">
    <PlainField {...props} />
    <PhoneActions phone={valueOf(props.rules, props.form.values, props.field.name)} />
  </div>
);

/** The two ceremonies side by side, each with its drawing. */
function Ceremonies({ subject, form, rules, setValue }: EditorFieldProps) {
  const viewOnly = useViewOnly();
  return (
    <div className="form-field is-wide" role="group" aria-labelledby="ceremonies-label">
      <span id="ceremonies-label">{t("Ceremonies")}</span>
      <div className="ceremony-choice">
        {fieldsOf(subject)
          .filter(({ name }) => CEREMONY_FIELDS.includes(name))
          .map(({ name, label }) => {
            const checked = Boolean(valueOf(rules, form.values, name));
            return (
              <label key={name} className={`checkbox-field${checked ? " is-checked" : ""}`}>
                <input
                  type="checkbox"
                  name={name}
                  checked={checked}
                  disabled={viewOnly || rules.locked.includes(name)}
                  onChange={(event) => setValue(name, event.target.checked)}
                />
                <PlaceIcon kind={name === "attends_church" ? "church" : "city_hall"} bare />
                <span>{label}</span>
              </label>
            );
          })}
      </div>
    </div>
  );
}

/** The children who come along; a pair's limit is for the two of them together. */
function Children({ form, facts: { companion }, change }: EditorFieldProps) {
  const others = companion ? childrenOf(companion) : 0;
  return (
    <div className="form-field is-wide">
      <ChildrenPicker
        menus={form.childMenus}
        onChange={(childMenus) => change({ childMenus })}
        min={0}
        max={Math.max(0, MAX_CHILDREN - others)}
        label={t("Children coming")}
        idPrefix="editor-children"
      />
      <small className="field-hint">
        {t(
          "Not on the guest list, but each takes a seat at this guest's table. Shown on their RSVP link, where they can change it.",
        )}
        {companion &&
          others > 0 &&
          ` ${t("At most {max} children for the two of them, and {name} already brings {n}.", { max: MAX_CHILDREN, name: companion.name, n: others })}`}
      </small>
    </div>
  );
}

const Payments = ({ field, form, change, pricing, files }: EditorFieldProps) => (
  <PaymentsEditor
    files={files}
    payments={form.payments}
    onChange={(payments) => change({ payments })}
    currency={currencyOf(form.values)}
    {...pricing}
    label={field.label}
    hint={field.hint}
  />
);

/** What is still to be paid, by date; one that is paid goes to the payments above, with today's date. */
const Planned = ({ field, form, change, pricing }: EditorFieldProps) => {
  const currency = currencyOf(form.values);
  return (
    <PlannedEditor
      planned={form.planned}
      onChange={(planned) => change({ planned })}
      onPaid={(paid) =>
        change({
          planned: form.planned.filter((one) => one !== paid),
          payments: [...form.payments, paidDraft(paid, currency)],
        })
      }
      currency={currency}
      priced={pricing.priced}
      label={field.label}
      hint={field.hint}
    />
  );
};

/** The final price of the drinks, and what it means for each guest. */
const DrinksTotal = (props: EditorFieldProps) => (
  <>
    <PlainField {...props} />
    <DrinksComparison
      drinks={drinksPrice(withAmounts(props.subject.config.fields, props.form.values), props.confirmedGuests)}
      guests={props.confirmedGuests}
      currency={currencyOf(props.form.values)}
    />
  </>
);

/** Who does something: typed, or tapped among the names that are likely. */
const Assignee = (props: EditorFieldProps) => (
  <div className="form-field is-wide">
    <PlainField {...props} />
    <AssigneeNames
      value={plainText(props.form.values.assignee)}
      tasks={props.subject.records as Task[]}
      onChange={(names) => props.setValue("assignee", names)}
    />
  </div>
);

/** The fields that aren't a plain control, by name. */
const OWN_EDITORS: Partial<Record<string, (props: EditorFieldProps) => React.ReactNode>> = {
  attends_church: Ceremonies,
  // Beside the church, in the same group.
  attends_city_hall: () => null,
  plus_one: NewPlusOne,
  assignee: Assignee,
  children_count: Children,
  currency: CurrencyField,
  phone: Phone,
  contact_phone: Phone,
  payments: Payments,
  planned_payments: Planned,
  price_drinks_total: DrinksTotal,
  fees: ({ field, form, change }) => (
    <FeesEditor
      fees={form.fees}
      onChange={(fees) => change({ fees })}
      currency={currencyOf(form.values)}
      label={field.label}
      hint={field.hint}
    />
  ),
  rate_on: ({ field, form, change }) => (
    <RateEditor
      name="rate_on"
      rate={form.rate}
      onChange={(rate) => change({ rate })}
      label={field.label}
      hint={field.hint}
    />
  ),
  rest_rate_on: ({ field, form, change }) => (
    <RateEditor
      name="rest_rate_on"
      rate={form.restRate}
      onChange={(restRate) => change({ restRate })}
      label={field.label}
      hint={field.hint}
      canFollowItem
    />
  ),
};

/** One field of a record's form, with an editor of its own where it needs one. */
export function EditorField(props: EditorFieldProps) {
  const Field = OWN_EDITORS[props.field.name] ?? PlainField;
  return <Field {...props} />;
}
