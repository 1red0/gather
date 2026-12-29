"use client";

import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { api, listAll, type ApiRecord } from "@/lib/client/api";
import { drinksPrice } from "@/lib/client/expenses";
import { currencyOf } from "@/lib/client/item-money";
import {
  DEFAULT_TABLE_CAPACITY,
  choices,
  findPartner,
  isCouple,
  isSpecialGuest,
  type Choice,
  paidTableOf,
  type FieldConfig,
  type ResourceConfig,
} from "@/lib/client/resources";
import { childrenOf, tableTitle } from "@/lib/client/seating";
import type { Attachment } from "@/lib/domain/attachments";
import { MAX_CHILDREN, tooManyChildren } from "@/lib/domain/enums";
import { hasPrice } from "@/lib/domain/price";
import { t, tServer } from "@/lib/i18n";

import { AttachmentList, useFileEditing } from "./Attachments";
import { ChildrenPicker, resizeMenus, type ChildMenu } from "./ChildrenPicker";
import { MenuChoice, MenuIcon } from "./MenuIcon";

type MenuType = "standard" | "vegetarian";
import { DrinksComparison } from "./DrinksComparison";
import { PlaceIcon } from "./EventInfo";
import { FeesEditor, feeDrafts, feePayload, type FeeDraft } from "./FeesEditor";
import { GuestCombobox } from "./GuestCombobox";
import { PaymentsEditor, paymentDrafts, paymentPayload, type PaymentDraft } from "./PaymentsEditor";
import { usePlanner } from "./PlannerContext";
import { RateEditor, rateDraft, ratePayload, type RateDraft } from "./RateEditor";
import { useToast } from "./Toast";
import { useModalDialog } from "./useModalDialog";
import { lockProps, useViewOnly, ViewOnlyFields } from "./ViewOnly";

type Values = Record<string, string | boolean>;

interface RecordEditorProps {
  config: ResourceConfig;
  record: ApiRecord | null;
  /** The records currently listed, used for pairing and unique table types. */
  records: ApiRecord[];
  /** Guests who replied yes, for a venue's real drinks price per person. */
  confirmedGuests?: number;
  /** Show the record's details without letting them be changed (view-only accounts). */
  readOnly?: boolean;
  onClose: () => void;
  onSaved: (message: string, isError?: boolean) => void | Promise<void>;
  /** Receipts of every expense, and what to call when this form changed them. */
  files?: Attachment[];
  onFilesChanged?: () => void;
}

/** Venue fields that only matter for the restaurant (menus and drinks). */
const PARTY_ONLY_FIELDS = new Set([
  "price_menu_standard",
  "price_menu_vegetarian",
  "price_menu_child",
  "price_menu_child_vegetarian",
  "price_menu_vendor",
  "price_drinks",
  "drinks_price_mode",
  "price_drinks_total",
]);
/** Venue fields that only matter for the church and City Hall (their fees). */
const CEREMONY_ONLY_FIELDS = new Set(["fees"]);
/** Fields with an editor and state of their own, added to the payload apart. */
const OWN_EDITOR_FIELDS = new Set(["fees", "payments", "rate_on", "rest_rate_on"]);
const CEREMONY_FIELDS = new Set(["attends_church", "attends_city_hall"]);
const DATE_KINDS = new Set(["date", "time", "datetime-local"]);

function editorFields(config: ResourceConfig, editing: boolean): FieldConfig[] {
  return config.fields.filter((field) => !field.createOnly || !editing);
}

function initialValues(fields: FieldConfig[], record: ApiRecord | null): Values {
  const values: Values = {};
  for (const field of fields) {
    const raw = record?.[field.name] ?? field.default ?? (field.kind === "checkbox" ? false : "");
    values[field.name] = field.kind === "checkbox" ? Boolean(raw) : raw == null ? "" : String(raw);
  }
  return values;
}

function toPayloadValue(field: FieldConfig, value: string | boolean): unknown {
  if (field.kind === "checkbox") return Boolean(value);
  const raw = String(value).trim();
  if (!raw) return null;
  if (field.name === "table_id") return Number.parseInt(raw, 10);
  if (field.kind === "number") return field.integer ? Number.parseInt(raw, 10) : Number(raw);
  return raw;
}

function FormField({
  field,
  wideOverride,
  children,
}: {
  field: FieldConfig;
  wideOverride?: boolean;
  children: ReactNode;
}) {
  const wide = wideOverride ?? field.wide;
  return (
    <label className={`form-field${wide ? " is-wide" : ""}`}>
      <span className={field.menuIcon ? "menu-with-icon" : undefined}>
        {field.menuIcon && <MenuIcon kind={field.menuIcon} />}
        {field.label}
        {field.required ? " *" : ""}
      </span>
      {children}
      {field.hint && <small className="field-hint">{field.hint}</small>}
    </label>
  );
}

interface ControlProps {
  field: FieldConfig;
  value: string | boolean;
  onChange: (value: string | boolean) => void;
  choices?: readonly Choice[];
  disabled?: boolean;
  emptyLabel?: string;
  /** The empty option can be picked (e.g. "No table assigned"). */
  allowEmpty?: boolean;
}

function Control({ field, value, onChange, choices, disabled, emptyLabel, allowEmpty }: ControlProps) {
  const viewOnly = useViewOnly();
  // Choices can't be read-only, so they are disabled for view-only accounts.
  const choiceDisabled = disabled || viewOnly;
  if (field.kind === "checkbox") {
    return (
      <label className={`form-field checkbox-field${field.wide ? " is-wide" : ""}`}>
        <input
          type="checkbox"
          name={field.name}
          checked={Boolean(value)}
          disabled={choiceDisabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{field.label}</span>
      </label>
    );
  }
  // Menus: a button per menu with its icon, like on the RSVP link.
  if (field.kind === "select" && field.name.endsWith("menu_type")) {
    const options = (choices ?? field.choices ?? []).filter(([kind]) => kind === "standard" || kind === "vegetarian");
    return (
      <div className={`form-field${field.wide ? " is-wide" : ""}`}>
        <span>
          {field.label}
          {field.required ? " *" : ""}
        </span>
        <MenuChoice
          name={field.name}
          label={field.label}
          value={value === "standard" || value === "vegetarian" ? value : ""}
          options={options as Array<[MenuType, string]>}
          onChange={onChange}
          required={field.required}
          disabled={choiceDisabled}
        />
        {field.hint && <small className="field-hint">{field.hint}</small>}
      </div>
    );
  }
  let control: ReactNode;
  if (field.kind === "select") {
    const options = choices ?? field.choices ?? [];
    control = (
      <select
        name={field.name}
        required={field.required}
        disabled={choiceDisabled}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" disabled={field.required && !allowEmpty}>
          {emptyLabel ?? t("Choose {label}", { label: field.label.toLowerCase() })}
        </option>
        {options.map(([optionValue, label]) => (
          <option key={optionValue} value={optionValue}>
            {label}
          </option>
        ))}
      </select>
    );
  } else if (field.kind === "textarea") {
    control = (
      <textarea
        name={field.name}
        rows={3}
        required={field.required}
        {...lockProps(viewOnly, disabled)}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  } else {
    control = (
      <input
        type={field.kind ?? "text"}
        name={field.name}
        required={field.required}
        // Date and time pickers can still open on a read-only field (iOS), so lock them fully.
        {...lockProps(viewOnly, disabled || (viewOnly && DATE_KINDS.has(field.kind ?? "")))}
        step={field.integer ? "1" : field.step}
        min={field.kind === "number" ? (field.min ?? 0) : undefined}
        max={field.max}
        inputMode={field.kind === "number" ? (field.integer ? "numeric" : "decimal") : undefined}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return <FormField field={field}>{control}</FormField>;
}

/** Fields for a new person (plus-one, partner): name, menu and phone. */
function PersonFields({
  nameLabel = t("Full name"),
  values,
  onChange,
}: {
  nameLabel?: string;
  values: Values;
  onChange: (name: string, value: string) => void;
}) {
  return (
    <div className="partner-field-grid">
      <Control
        field={{ name: "name", label: nameLabel, required: true }}
        value={values.name ?? ""}
        onChange={(value) => onChange("name", String(value))}
      />
      <Control
        field={{ name: "menu_type", label: t("Menu"), kind: "select", choices: choices("menu_type"), required: true }}
        value={values.menu_type ?? ""}
        onChange={(value) => onChange("menu_type", String(value))}
      />
      <Control
        field={{ name: "phone", label: t("Phone"), kind: "tel" }}
        value={values.phone ?? ""}
        onChange={(value) => onChange("phone", String(value))}
      />
    </div>
  );
}

const personPayload = (values: Values) => ({
  name: String(values.name ?? "").trim(),
  menu_type: String(values.menu_type ?? ""),
  phone: String(values.phone ?? "").trim() || null,
});

/** Takes the red mark off a field; its group (a list of payments) keeps its own while another field in it is marked. */
function unmark(field: Element) {
  field.removeAttribute("aria-invalid");
  const marked = field.closest(".is-invalid");
  if (!marked?.querySelector("[aria-invalid]")) marked?.classList.remove("is-invalid");
}

export function RecordEditor({
  config,
  record,
  records,
  confirmedGuests = 0,
  readOnly = false,
  onClose,
  onSaved,
  files = [],
  onFilesChanged = () => {},
}: RecordEditorProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const showToast = useToast();
  const { currency: shownCurrency, formatMoney } = usePlanner();
  const editing = record !== null;
  const isGuests = config.key === "guests";
  const paidTable = paidTableOf(config.key);
  const fields = editorFields(config, editing);

  const [values, setValues] = useState<Values>(() => initialValues(fields, record));
  const [childMenus, setChildMenus] = useState<ChildMenu[]>(() =>
    resizeMenus((record?.children_menus as ChildMenu[] | undefined) ?? [], Number(record?.children_count ?? 0)),
  );
  const [fees, setFees] = useState<FeeDraft[]>(() => feeDrafts(record?.fees));
  const [payments, setPayments] = useState<PaymentDraft[]>(() => paymentDrafts(record?.payments));
  const [rate, setRate] = useState<RateDraft>(() => rateDraft(record?.rate_on, "today"));
  const [restRate, setRestRate] = useState<RateDraft>(() => rateDraft(record?.rest_rate_on, "same"));
  const [tables, setTables] = useState<ApiRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // New guest's plus-one.
  const [plusOne, setPlusOne] = useState<Values>({});
  // Existing guest without a partner: pick one or add one.
  const [partnerGuestId, setPartnerGuestId] = useState("");
  const [newPartner, setNewPartner] = useState<Values>({});
  // Existing couple: edit the other half alongside.
  const partner = isGuests && record ? findPartner(record, records) : undefined;
  const [coupleValues, setCoupleValues] = useState<Values>(() => ({
    name: partner?.name ?? "",
    menu_type: partner?.menu_type ?? "standard",
    phone: partner?.phone ?? "",
  }));

  const candidates = isGuests && record && !partner ? pairingCandidates(record, records) : [];
  const [partnerMode, setPartnerMode] = useState<"existing" | "new">(candidates.length ? "existing" : "new");

  // Typing in the form: a stray tap outside or Escape then shakes the dialog
  // instead of closing it and losing the typing.
  const dirty = useRef(false);
  const { close, dismiss, dialogProps, askedToDiscard, keepEditing } = useModalDialog(dialogRef, () => dirty.current);

  const fileEditing = useFileEditing({
    table: paidTable,
    itemId: record?.id ?? null,
    files,
    onChanged: onFilesChanged,
    onWaiting: () => {
      dirty.current = true;
    },
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // With a mouse, start typing in the first field. On a phone, focusing a
    // field pops up the keyboard or, for a select, the iOS picker, so leave
    // focus on the dialog's close button instead.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      dialog.querySelector<HTMLElement>(".form-grid input, .form-grid select, .form-grid textarea")?.focus();
    }
  }, []);

  // One field can lock or fill in another (the bride and groom have no side):
  // after every change, take the red mark off fields that no longer miss anything.
  useEffect(() => {
    dialogRef.current?.querySelectorAll(".is-invalid [aria-invalid]").forEach((field) => {
      if (!field.matches(":invalid")) unmark(field);
    });
  });

  useEffect(() => {
    if (!isGuests) return;
    listAll("/api/v1/tables")
      .then(setTables)
      .catch((loadError) =>
        showToast(tServer((loadError as Error).message) || t("Could not load existing tables."), true),
      );
  }, [isGuests, showToast]);

  // ---- Derived guest rules -------------------------------------------------
  const guestType = values.guest_type;
  // The message is kept on the guest who holds the link; their plus-one sees it too.
  const guestMessage =
    isGuests && record ? ((record.rsvp_message ?? partner?.rsvp_message) as string | null | undefined) : null;
  const couple = isGuests && isCouple(guestType);
  const special = isGuests && isSpecialGuest(guestType);
  const weddingPartyTable = tables.find((table) => table.table_type === "wedding_party");
  const sideChoices = choices("guest_side").filter(([value]) => (couple ? value === "none" : value !== "none"));
  const tableValue = special ? String(weddingPartyTable?.id ?? "") : String(values.table_id ?? "");
  const bringsPlusOne = !editing && isGuests && (couple || Boolean(values.plus_one));
  // The bride and groom are added in one go: the form asks for both.
  const addingCouple = !editing && couple;
  const otherIsBride = guestType === "groom";
  // Only a single guest names a plus-one on their link (or one who already did).
  // A pair gives one gift, recorded on the guest who brings the plus-one.
  const giftHolder =
    isGuests && record && partner && !isCouple(record.guest_type) && record.partner_id == null ? partner : undefined;
  const pairingNow =
    editing &&
    isGuests &&
    !partner &&
    ((partnerMode === "existing" && Boolean(partnerGuestId)) ||
      (partnerMode === "new" && Boolean(String(newPartner.name ?? "").trim())));
  const pickedPartner =
    partnerMode === "existing" && partnerGuestId
      ? records.find((item) => String(item.id) === partnerGuestId)
      : undefined;
  // The children limit is for the two of them together.
  const companion = partner ?? pickedPartner;
  const companionChildren = companion ? childrenOf(companion) : 0;

  // ---- Derived table rules ------------------------------------------------
  const tableTypeChoices = choices("table_type").filter(([value]) => {
    if (value !== "parents" && value !== "wedding_party") return true;
    if (record?.table_type === value) return true;
    return !records.some((table) => table.table_type === value && table.id !== record?.id);
  });

  function setValue(name: string, value: string | boolean) {
    setValues((current) => {
      const next = { ...current, [name]: value };
      // Picking a table type suggests its usual number of seats; the wedding
      // party table is always table 1, and leaving it frees that number.
      if (config.key === "tables" && name === "table_type") {
        next.capacity = String(DEFAULT_TABLE_CAPACITY[String(value)] ?? current.capacity);
        if (value === "wedding_party") next.table_number = "1";
        else if (current.table_type === "wedding_party") next.table_number = "";
      }
      if (isGuests && name === "guest_type") {
        const nowCouple = isCouple(value);
        if (nowCouple) next.guest_side = "none";
        else if (next.guest_side === "none") next.guest_side = "";
        // The couple and godparents always come to both ceremonies.
        if (isSpecialGuest(value)) {
          next.attends_church = true;
          next.attends_city_hall = true;
        }
      }
      return next;
    });
  }

  function choicesFor(field: FieldConfig): readonly Choice[] | undefined {
    if (field.name === "table_id") {
      return tables.map((table) => [
        String(table.id),
        `${tableTitle(table)} · ${t("{n} available", { n: table.available_seats })}`,
      ]);
    }
    if (field.name === "guest_side" && isGuests) return sideChoices;
    // The bride and groom are only ever added together, so nobody on the list can become one of them alone.
    if (field.name === "guest_type" && isGuests && editing && !isCouple(record.guest_type))
      return field.choices?.filter(([value]) => !isCouple(value));
    if (field.name === "table_type") return tableTypeChoices;
    return undefined;
  }

  /** The field as the rest of the form makes it: some are required only for one choice of another. */
  function asRequired(field: FieldConfig): FieldConfig {
    const { requiredWhen } = field;
    return requiredWhen && values[requiredWhen.field] === requiredWhen.value
      ? { ...field, required: true, hint: requiredWhen.hint }
      : field;
  }

  function effectiveValue(field: FieldConfig): string | boolean {
    if (isGuests && field.name === "table_id") return tableValue;
    if (isGuests && field.name === "guest_side" && couple) return "none";
    if (isGuests && field.name === "plus_one") return bringsPlusOne;
    if (isGuests && CEREMONY_FIELDS.has(field.name) && special) return true;
    if (isGuests && field.name === "gift_amount" && giftHolder) return "";
    return values[field.name] ?? "";
  }

  function fieldWithHint(field: FieldConfig): FieldConfig {
    if (isGuests && field.name === "gift_amount")
      return { ...field, hint: [giftInEuros(), giftHint()].filter(Boolean).join(" ") || undefined };
    if (addingCouple && field.name === "guest_type") {
      return {
        ...field,
        hint: otherIsBride
          ? t("The bride is added together with the groom: fill in her details below.")
          : t("The groom is added together with the bride: fill in his details below."),
      };
    }
    return field.money ? { ...field, label: `${field.label} (${currency})` } : field;
  }

  /** Gifts are kept in RON: when the app shows euros, say so and what the amount comes to. */
  function giftInEuros(): string | undefined {
    const amount = Number(effectiveValue({ name: "gift_amount", label: "" }));
    return shownCurrency === "EUR" && amount > 0
      ? t("Typed in RON, which is {amount} at today's rate.", { amount: formatMoney(amount) })
      : undefined;
  }

  function giftHint(): string | undefined {
    if (giftHolder)
      return t(
        "A couple gives one gift: it is recorded on {name}, who brings them. Unlink them to record a separate gift.",
        { name: giftHolder.name },
      );
    if (partner) return t("The gift of the couple ({name} included).", { name: partner.name });
    if (pickedPartner?.gift_amount != null)
      return t("{name}'s gift will be added to this one when you save.", { name: pickedPartner.name });
    return undefined;
  }

  function isDisabled(field: FieldConfig): boolean {
    if (config.key === "tables" && field.name === "table_number") return values.table_type === "wedding_party";
    if (isGuests && field.name === "guest_side") return couple;
    if (isGuests && field.name === "guest_type") return editing && isCouple(record?.guest_type);
    if (isGuests && field.name === "table_id") return special;
    if (isGuests && field.name === "gift_amount") return Boolean(giftHolder);
    if (isGuests && field.name === "plus_one") return couple;
    if (isGuests && CEREMONY_FIELDS.has(field.name)) return special;
    return false;
  }

  /** What this record is priced in, as picked in the form. */
  const currency = currencyOf(values);

  const priced = paidTable !== null && hasPrice(paidTable, { ...values, fees: feePayload(fees) });

  const isHidden = (field: FieldConfig) => {
    // The bride and groom don't give gifts.
    if (field.name === "gift_amount") return couple;
    if (config.key !== "venues") return false;
    // Church and City Hall venues list fees instead of menus and drinks.
    const restaurant = (values.venue_type || "restaurant") === "restaurant";
    // A fixed price per person has no other final price.
    if (field.name === "price_drinks_total" && values.drinks_price_mode !== "average_per_person") return true;
    return restaurant ? CEREMONY_ONLY_FIELDS.has(field.name) : PARTY_ONLY_FIELDS.has(field.name);
  };

  function buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      if (!isHidden(field) && !OWN_EDITOR_FIELDS.has(field.name))
        payload[field.name] = toPayloadValue(field, effectiveValue(field));
    }
    if (config.key === "venues" && !isHidden({ name: "fees", label: "" })) payload.fees = feePayload(fees);
    if (fields.some((field) => field.name === "payments")) {
      payload.payments = paymentPayload(payments);
      payload.rate_on = ratePayload(rate, "today");
      payload.rest_rate_on = ratePayload(restRate, "same");
    }
    if (bringsPlusOne) {
      payload.partner = personPayload(plusOne);
    }
    // The plus-one's gift is the pair's, kept on their guest.
    if (giftHolder) delete payload.gift_amount;
    if (isGuests) {
      delete payload.children_count;
      payload.children_menus = childMenus;
    }
    return payload;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (readOnly) return;
    setSaving(true);
    setError(null);
    try {
      const payload = buildPayload();
      if (pairingNow) {
        // Pairing adds the plus-one's gift to this guest's: save a changed amount first, then leave it alone.
        const gift = payload.gift_amount ?? null;
        const first: Record<string, unknown> = {};
        if (gift !== (record.gift_amount == null ? null : Number(record.gift_amount))) first.gift_amount = gift;
        // Fewer children may be what lets the two be paired.
        if (childMenus.length < childrenOf(record)) first.children_menus = childMenus;
        if (Object.keys(first).length) await api(`${config.endpoint}/${record.id}`, { method: "PATCH", body: first });
        delete payload.gift_amount;
      }
      if (editing && isGuests && !partner) {
        if (partnerMode === "existing" && partnerGuestId) {
          await api(`/api/v1/guests/${record.id}/partner`, {
            method: "PATCH",
            body: { partner_guest_id: Number(partnerGuestId) },
          });
        } else if (partnerMode === "new" && String(newPartner.name ?? "").trim()) {
          await api(`/api/v1/guests/${record.id}/partner`, {
            method: "PATCH",
            body: { new_partner: personPayload(newPartner) },
          });
        }
      }
      const saved = await api<ApiRecord>(editing ? `${config.endpoint}/${record.id}` : config.endpoint, {
        method: editing ? "PATCH" : "POST",
        body: payload,
      });
      if (editing && partner && isCouple(record.guest_type)) {
        await api(`/api/v1/guests/${partner.id}`, { method: "PATCH", body: personPayload(coupleValues) });
      }
      const failed = await fileEditing.sendWaiting(saved as { id: number; payments?: Array<{ id: number }> }, payments);
      // The record itself is saved: saving again would add it twice, so close and say what is missing.
      if (failed.length)
        await onSaved(
          t("Saved, but these files could not be added: {names}. Open it again to add them.", {
            names: failed.join(", "),
          }),
          true,
        );
      else await onSaved(editing ? config.phrases.updated : config.phrases.added);
    } catch (saveError) {
      setError(tServer((saveError as Error).message) || t("Could not save these details."));
    } finally {
      setSaving(false);
    }
  }

  async function unlinkPartner() {
    if (!record || !partner) return;
    if (
      !window.confirm(
        t("Unlink {a} and {b}? Both stay on the guest list as separate guests.", { a: record.name, b: partner.name }),
      )
    )
      return;
    try {
      await api(`/api/v1/guests/${record.id}/partner`, { method: "DELETE" });
      await onSaved(t("Guest pairing removed."));
    } catch (unlinkError) {
      setError(tServer((unlinkError as Error).message) || t("Could not unlink these guests."));
    }
  }

  return (
    <dialog ref={dialogRef} className="editor-dialog" aria-labelledby="dialog-title" onClose={onClose} {...dialogProps}>
      <form
        onSubmit={handleSubmit}
        onInput={() => {
          dirty.current = true;
        }}
        onChange={(event) => {
          dirty.current = true;
          unmark(event.target as HTMLElement);
        }}
        // A required field left empty: mark it in red and say so in the
        // app's own words, instead of the browser's bubble in English.
        onInvalidCapture={(event) => {
          event.preventDefault();
          const field = event.target as HTMLElement;
          field.setAttribute("aria-invalid", "true");
          field.closest(".form-field")?.classList.add("is-invalid");
          const form = event.currentTarget;
          // The first empty field (a fieldset around it counts as invalid too, so skip those).
          if (form.querySelector("input:invalid, select:invalid, textarea:invalid") === field) {
            field.focus({ preventScroll: true });
            field.scrollIntoView({ block: "center", behavior: "smooth" });
            setError(t("Fill in the fields marked in red."));
          }
        }}
      >
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">{config.phrases.details}</p>
            <h2 id="dialog-title">
              {readOnly
                ? String(record?.name ?? record?.title ?? config.phrases.details)
                : editing
                  ? config.phrases.edit
                  : config.phrases.add}
            </h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label={t("Close dialog")}
            title={t("Close")}
            onClick={dismiss}
          >
            ×
          </button>
        </div>

        {/* View-only accounts see every field, locked but still copyable. */}
        <ViewOnlyFields viewOnly={readOnly}>
          <div className="form-grid">
            {guestMessage && (
              <div className="form-field is-wide">
                <span>{t("Their message")}</span>
                <blockquote className="guest-message-full">{guestMessage}</blockquote>
                <small className="field-hint">
                  {t("Left with their RSVP answer. Only they can change it, on their link.")}
                </small>
              </div>
            )}
            {fields
              .filter((field) => !isHidden(field))
              .map(asRequired)
              .map((field) =>
                isGuests && CEREMONY_FIELDS.has(field.name) ? (
                  field.name === "attends_church" && (
                    <div
                      key="ceremonies"
                      className="form-field is-wide"
                      role="group"
                      aria-labelledby="ceremonies-label"
                    >
                      <span id="ceremonies-label">{t("Ceremonies")}</span>
                      <div className="ceremony-choice">
                        {fields
                          .filter((item) => CEREMONY_FIELDS.has(item.name))
                          .map((item) => (
                            <label
                              key={item.name}
                              className={`checkbox-field${effectiveValue(item) ? " is-checked" : ""}`}
                            >
                              <input
                                type="checkbox"
                                name={item.name}
                                checked={Boolean(effectiveValue(item))}
                                disabled={readOnly || isDisabled(item)}
                                onChange={(event) => setValue(item.name, event.target.checked)}
                              />
                              <PlaceIcon kind={item.name === "attends_church" ? "church" : "city_hall"} bare />
                              <span>{item.label}</span>
                            </label>
                          ))}
                      </div>
                      <small className="field-hint">
                        {special
                          ? t("The bride, groom and godparents are at both ceremonies.")
                          : t("Everyone comes to the restaurant. A plus-one comes along to the ceremonies.")}
                      </small>
                    </div>
                  )
                ) : config.key === "venues" && field.name === "fees" ? (
                  <FeesEditor
                    key="fees"
                    fees={fees}
                    onChange={setFees}
                    currency={currency}
                    label={field.label}
                    hint={field.hint}
                  />
                ) : field.name === "rate_on" ? (
                  <RateEditor
                    key="rate"
                    name="rate_on"
                    rate={rate}
                    onChange={setRate}
                    label={field.label}
                    hint={field.hint}
                  />
                ) : field.name === "rest_rate_on" ? (
                  <RateEditor
                    key="rest-rate"
                    name="rest_rate_on"
                    rate={restRate}
                    onChange={setRestRate}
                    label={field.label}
                    hint={field.hint}
                    canFollowItem
                  />
                ) : field.name === "payments" ? (
                  <PaymentsEditor
                    key="payments"
                    files={fileEditing}
                    payments={payments}
                    onChange={setPayments}
                    currency={currency}
                    priced={priced}
                    label={field.label}
                    hint={field.hint}
                  />
                ) : isGuests && field.name === "children_count" ? (
                  <div key="children" className="form-field is-wide">
                    <ChildrenPicker
                      menus={childMenus}
                      onChange={setChildMenus}
                      min={0}
                      max={Math.max(0, MAX_CHILDREN - companionChildren)}
                      label={t("Children coming")}
                      idPrefix="editor-children"
                    />
                    <small className="field-hint">
                      {t(
                        "Not on the guest list, but each takes a seat at this guest's table. Shown on their RSVP link, where they can change it.",
                      )}
                      {companion &&
                        companionChildren > 0 &&
                        ` ${t("At most {max} children for the two of them, and {name} already brings {n}.", { max: MAX_CHILDREN, name: companion.name, n: companionChildren })}`}
                    </small>
                  </div>
                ) : field.name === "price_drinks_total" ? (
                  <Fragment key={field.name}>
                    <Control
                      field={{ ...field, label: `${field.label} (${currency})` }}
                      value={effectiveValue(field)}
                      onChange={(value) => setValue(field.name, value)}
                    />
                    <DrinksComparison
                      drinks={drinksPrice(values, confirmedGuests)}
                      guests={confirmedGuests}
                      currency={currency}
                    />
                  </Fragment>
                ) : (
                  <Control
                    // Made anew when it stops being required, so it doesn't stay marked in red.
                    key={`${field.name}${field.required ? " *" : ""}`}
                    field={fieldWithHint(field)}
                    value={effectiveValue(field)}
                    onChange={(value) => setValue(field.name, value)}
                    choices={choicesFor(field)}
                    disabled={isDisabled(field)}
                    emptyLabel={field.name === "table_id" ? t("No table assigned") : undefined}
                    allowEmpty={field.name === "table_id"}
                  />
                ),
              )}

            <AttachmentList editing={fileEditing} label={t("Files")} />

            {bringsPlusOne && (
              <section className="partner-details">
                <div className="partner-heading">
                  <h3>{!addingCouple ? t("Plus-one details") : otherIsBride ? t("Bride") : t("Groom")}</h3>
                  <p>
                    {addingCouple
                      ? t("The bride and groom are added together and sit at the wedding table.")
                      : t("They will be added as a guest and seated with you.")}
                  </p>
                </div>
                <PersonFields
                  nameLabel={!addingCouple ? undefined : otherIsBride ? t("Bride's name") : t("Groom's name")}
                  values={plusOne}
                  onChange={(name, value) => setPlusOne((current) => ({ ...current, [name]: value }))}
                />
              </section>
            )}

            {isGuests && record && partner && (
              <section className="partner-details">
                <div className="partner-heading">
                  <h3>{t("Plus-one")}</h3>
                  {isCouple(record.guest_type) ? (
                    <p>{t("The bride and groom are each other's plus-one.")}</p>
                  ) : (
                    <div className="pair-card">
                      <p className="pair-names">
                        <strong>{record.name}</strong> {t("comes with")} <strong>{partner.name}</strong>
                      </p>
                      <p>{t("They sit together and share the same RSVP.")}</p>
                    </div>
                  )}
                </div>
                {isCouple(record.guest_type) ? (
                  <div className="couple-edit-grid">
                    <Control
                      field={{
                        name: "couple_partner_name",
                        label: partner.guest_type === "bride" ? t("Bride's name") : t("Groom's name"),
                        required: true,
                      }}
                      value={coupleValues.name}
                      onChange={(value) => setCoupleValues((current) => ({ ...current, name: value }))}
                    />
                    <Control
                      field={{
                        name: "couple_partner_menu_type",
                        label: t("Menu"),
                        kind: "select",
                        choices: choices("menu_type"),
                        required: true,
                      }}
                      value={coupleValues.menu_type}
                      onChange={(value) => setCoupleValues((current) => ({ ...current, menu_type: value }))}
                    />
                    <Control
                      field={{ name: "couple_partner_phone", label: t("Phone"), kind: "tel" }}
                      value={coupleValues.phone}
                      onChange={(value) => setCoupleValues((current) => ({ ...current, phone: value }))}
                    />
                    <p className="couple-rsvp-fixed">
                      <span>RSVP</span>
                      <strong>{t("Yes")}</strong>
                    </p>
                  </div>
                ) : readOnly ? null : (
                  <button className="button button-secondary unlink-button" type="button" onClick={unlinkPartner}>
                    {t("Unlink {name}", { name: partner.name })}
                  </button>
                )}
              </section>
            )}

            {isGuests && record && !partner && !readOnly && (
              <section className="partner-details">
                <div className="partner-heading">
                  <h3>{t("Plus-one")}</h3>
                  <p>
                    {isCouple(record.guest_type)
                      ? record.guest_type === "bride"
                        ? t("Add the groom or select the existing one.")
                        : t("Add the bride or select the existing one.")
                      : t("Add a new guest or select someone already on the list.")}{" "}
                    {t("Type and side will stay aligned with this guest.")}
                  </p>
                </div>
                <div className="partner-mode-toggle" role="radiogroup" aria-label={t("Plus-one entry method")}>
                  {(["existing", "new"] as const).map((mode) => (
                    <label key={mode}>
                      <input
                        type="radio"
                        name="partner_mode"
                        value={mode}
                        checked={partnerMode === mode}
                        onChange={() => setPartnerMode(mode)}
                      />
                      <span>{mode === "existing" ? t("Existing guest") : t("New guest")}</span>
                    </label>
                  ))}
                </div>
                {partnerMode === "existing" ? (
                  <GuestCombobox
                    label={t("Plus-one")}
                    guests={candidates}
                    value={partnerGuestId}
                    onChange={setPartnerGuestId}
                    hint={
                      pickedPartner && childMenus.length + companionChildren > MAX_CHILDREN
                        ? tServer(tooManyChildren(childMenus.length + companionChildren))
                        : t("Only guests who are not paired yet are listed.")
                    }
                  />
                ) : (
                  <NewPartnerFields
                    values={newPartner}
                    onChange={(name, value) => setNewPartner((current) => ({ ...current, [name]: value }))}
                  />
                )}
              </section>
            )}
          </div>
        </ViewOnlyFields>

        <div className={`dialog-actions${askedToDiscard ? " is-asking" : ""}`}>
          {/* In the sticky footer, beside Save, so it is seen wherever the form is scrolled. */}
          {error && !askedToDiscard && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {askedToDiscard && !readOnly ? (
            <>
              <p className="discard-question" role="alert">
                {t("You have unsaved changes.")}
              </p>
              <button className="button button-quiet discard-button" type="button" onClick={close}>
                {t("Discard")}
              </button>
              <button
                className="button button-primary"
                type="button"
                onClick={() => {
                  keepEditing();
                  // The bar goes away with this button: put focus back in the form.
                  dialogRef.current
                    ?.querySelector<HTMLElement>(".form-grid :is(input, select, textarea):not(:disabled)")
                    ?.focus({ preventScroll: true });
                }}
              >
                {t("Keep editing")}
              </button>
            </>
          ) : readOnly ? (
            <button className="button button-primary" type="button" onClick={close}>
              {t("Close")}
            </button>
          ) : (
            <>
              <button className="button button-quiet" type="button" onClick={close}>
                {t("Cancel")}
              </button>
              <button
                className="button button-primary"
                type="submit"
                disabled={saving || fileEditing.preparing}
                aria-busy={saving}
              >
                {saving ? t("Saving...") : editing ? t("Save changes") : t("Save details")}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}

/**
 * Optional plus-one for an existing guest: leaving the name empty saves the
 * guest without adding anyone, so the fields are only required once started.
 */
function NewPartnerFields({ values, onChange }: { values: Values; onChange: (name: string, value: string) => void }) {
  const started = Boolean(String(values.name ?? "").trim() || values.menu_type || String(values.phone ?? "").trim());
  return (
    <div className="partner-field-grid">
      <Control
        field={{ name: "new_partner_name", label: t("Full name"), required: started }}
        value={values.name ?? ""}
        onChange={(value) => onChange("name", String(value))}
      />
      <Control
        field={{
          name: "new_partner_menu_type",
          label: t("Menu"),
          kind: "select",
          choices: choices("menu_type"),
          required: started,
        }}
        value={values.menu_type ?? ""}
        onChange={(value) => onChange("menu_type", String(value))}
      />
      <Control
        field={{ name: "new_partner_phone", label: t("Phone"), kind: "tel" }}
        value={values.phone ?? ""}
        onChange={(value) => onChange("phone", String(value))}
      />
    </div>
  );
}

function pairingCandidates(guest: ApiRecord, guests: ApiRecord[]): ApiRecord[] {
  const opposite = guest.guest_type === "bride" ? "groom" : "bride";
  return guests.filter((other) => {
    const owned = guests.some((owner) => owner.partner_id === other.id);
    const available = other.id !== guest.id && other.partner_id == null && !other.plus_one && !owned;
    if (!available) return false;
    return isCouple(guest.guest_type) ? other.guest_type === opposite : !isCouple(other.guest_type);
  });
}
