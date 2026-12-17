"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { api, listAll, type ApiRecord } from "@/lib/client/api";
import { capitalize } from "@/lib/client/format";
import {
  TABLE_CAPACITY,
  enumChoices,
  isCouple,
  isSpecialGuest,
  type Choice,
  type FieldConfig,
  type ResourceConfig,
} from "@/lib/client/resources";

import { useToast } from "./Toast";

type Values = Record<string, string | boolean>;

interface RecordEditorProps {
  config: ResourceConfig;
  record: ApiRecord | null;
  /** The records currently listed, used for pairing and unique table types. */
  records: ApiRecord[];
  onClose: () => void;
  onSaved: (message: string) => void | Promise<void>;
}

const partnerMenuChoices = enumChoices.menu_type;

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

function FormField({ field, wideOverride, children }: { field: FieldConfig; wideOverride?: boolean; children: ReactNode }) {
  const wide = wideOverride ?? field.wide;
  return (
    <label className={`form-field${wide ? " is-wide" : ""}`}>
      <span>{field.label}{field.required ? " *" : ""}</span>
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
  if (field.kind === "checkbox") {
    return (
      <label className={`form-field checkbox-field${field.wide ? " is-wide" : ""}`}>
        <input type="checkbox" name={field.name} checked={Boolean(value)} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
        <span>{field.label}</span>
      </label>
    );
  }
  let control: ReactNode;
  if (field.kind === "select") {
    const options = choices ?? field.choices ?? [];
    control = (
      <select name={field.name} required={field.required} disabled={disabled} value={String(value)} onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled={field.required && !allowEmpty}>
          {emptyLabel ?? `Choose ${field.label.toLowerCase()}`}
        </option>
        {options.map(([optionValue, label]) => (
          <option key={optionValue} value={optionValue}>{label}</option>
        ))}
      </select>
    );
  } else if (field.kind === "textarea") {
    control = (
      <textarea name={field.name} rows={3} required={field.required} disabled={disabled} value={String(value)} onChange={(event) => onChange(event.target.value)} />
    );
  } else {
    control = (
      <input
        type={field.kind ?? "text"}
        name={field.name}
        required={field.required}
        disabled={disabled}
        step={field.integer ? "1" : field.step}
        min={field.kind === "number" ? 0 : undefined}
        inputMode={field.kind === "number" ? (field.integer ? "numeric" : "decimal") : undefined}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return <FormField field={field}>{control}</FormField>;
}

/** Fields for a new person (plus-one, partner): name, menu and phone. */
function PersonFields({ values, onChange }: { values: Values; onChange: (name: string, value: string) => void }) {
  return (
    <div className="partner-field-grid">
      <Control field={{ name: "name", label: "Full name", required: true }} value={values.name ?? ""} onChange={(value) => onChange("name", String(value))} />
      <Control
        field={{ name: "menu_type", label: "Menu", kind: "select", choices: partnerMenuChoices, required: true }}
        value={values.menu_type ?? ""}
        onChange={(value) => onChange("menu_type", String(value))}
      />
      <Control field={{ name: "phone", label: "Phone", kind: "tel" }} value={values.phone ?? ""} onChange={(value) => onChange("phone", String(value))} />
    </div>
  );
}

const personPayload = (values: Values) => ({
  name: String(values.name ?? "").trim(),
  menu_type: String(values.menu_type ?? ""),
  phone: String(values.phone ?? "").trim() || null,
});

export function RecordEditor({ config, record, records, onClose, onSaved }: RecordEditorProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const showToast = useToast();
  const editing = record !== null;
  const isGuests = config.key === "guests";
  const fields = editorFields(config, editing);

  const [values, setValues] = useState<Values>(() => initialValues(fields, record));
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

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>(".form-grid input, .form-grid select, .form-grid textarea")?.focus();
  }, []);

  useEffect(() => {
    if (!isGuests) return;
    listAll("/api/v1/tables")
      .then(setTables)
      .catch((loadError) => showToast((loadError as Error).message || "Could not load existing tables.", true));
  }, [isGuests, showToast]);

  // ---- Derived guest rules -------------------------------------------------
  const guestType = values.guest_type;
  const couple = isGuests && isCouple(guestType);
  const special = isGuests && isSpecialGuest(guestType);
  const weddingPartyTable = tables.find((table) => table.table_type === "wedding_party");
  const sideChoices = couple ? enumChoices.guest_side.filter(([value]) => value === "none") : enumChoices.guest_side.filter(([value]) => value !== "none");
  const tableValue = special ? String(weddingPartyTable?.id ?? "") : String(values.table_id ?? "");
  const bringsPlusOne = !editing && isGuests && (couple || Boolean(values.plus_one));

  // ---- Derived table rules ------------------------------------------------
  const tableTypeChoices = enumChoices.table_type.filter(([value]) => {
    if (value !== "parents" && value !== "wedding_party") return true;
    if (record?.table_type === value) return true;
    return !records.some((table) => table.table_type === value && table.id !== record?.id);
  });
  const fixedCapacity = TABLE_CAPACITY[String(values.table_type)] ?? 10;

  function setValue(name: string, value: string | boolean) {
    setValues((current) => {
      const next = { ...current, [name]: value };
      if (isGuests && name === "guest_type") {
        const nowCouple = isCouple(value);
        if (nowCouple) next.guest_side = "none";
        else if (next.guest_side === "none") next.guest_side = "";
      }
      return next;
    });
  }

  function choicesFor(field: FieldConfig): readonly Choice[] | undefined {
    if (field.name === "table_id") {
      return tables.map((table) => [
        String(table.id),
        `Table ${table.id}${table.name ? ` · ${table.name}` : ""} · ${table.available_seats} available`,
      ]);
    }
    if (field.name === "guest_side" && isGuests) return sideChoices;
    if (field.name === "table_type") return tableTypeChoices;
    return undefined;
  }

  function effectiveValue(field: FieldConfig): string | boolean {
    if (isGuests && field.name === "table_id") return tableValue;
    if (isGuests && field.name === "guest_side" && couple) return "none";
    if (isGuests && field.name === "plus_one") return bringsPlusOne;
    if (config.key === "tables" && field.name === "capacity") return String(fixedCapacity);
    return values[field.name] ?? "";
  }

  function isDisabled(field: FieldConfig): boolean {
    if (isGuests && field.name === "guest_side") return couple;
    if (isGuests && field.name === "guest_type") return editing && isCouple(record?.guest_type);
    if (isGuests && field.name === "table_id") return special;
    if (isGuests && field.name === "plus_one") return couple;
    if (config.key === "tables" && field.name === "capacity") return true;
    return false;
  }

  function buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    for (const field of fields) payload[field.name] = toPayloadValue(field, effectiveValue(field));
    if (bringsPlusOne) {
      payload.partner = personPayload(plusOne);
    }
    return payload;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = buildPayload();
      if (editing && isGuests && !partner) {
        if (partnerMode === "existing" && partnerGuestId) {
          await api(`/api/v1/guests/${record.id}/partner`, { method: "PATCH", body: { partner_guest_id: Number(partnerGuestId) } });
        } else if (partnerMode === "new" && String(newPartner.name ?? "").trim()) {
          await api(`/api/v1/guests/${record.id}/partner`, { method: "PATCH", body: { new_partner: personPayload(newPartner) } });
        }
      }
      await api(editing ? `${config.endpoint}/${record.id}` : config.endpoint, {
        method: editing ? "PATCH" : "POST",
        body: payload,
      });
      if (editing && partner && isCouple(record.guest_type)) {
        await api(`/api/v1/guests/${partner.id}`, { method: "PATCH", body: personPayload(coupleValues) });
      }
      await onSaved(`${capitalize(config.singular)} ${editing ? "updated" : "added"}.`);
    } catch (saveError) {
      setError((saveError as Error).message || "Could not save these details.");
    } finally {
      setSaving(false);
    }
  }

  async function unlinkPartner() {
    if (!record) return;
    try {
      await api(`/api/v1/guests/${record.id}/partner`, { method: "DELETE" });
      await onSaved("Guest pairing removed.");
    } catch (unlinkError) {
      setError((unlinkError as Error).message || "Could not unlink these guests.");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="editor-dialog"
      aria-labelledby="dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current.close();
      }}
    >
      <form onSubmit={handleSubmit}>
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">{config.title.toUpperCase()} DETAILS</p>
            <h2 id="dialog-title">{editing ? `Edit ${config.singular}` : `Add ${config.singular}`}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close dialog" title="Close" onClick={() => dialogRef.current?.close()}>
            ×
          </button>
        </div>

        <div className="form-grid">
          {fields.map((field) => (
            <Control
              key={field.name}
              field={field}
              value={effectiveValue(field)}
              onChange={(value) => setValue(field.name, value)}
              choices={choicesFor(field)}
              disabled={isDisabled(field)}
              emptyLabel={field.name === "table_id" ? "No table assigned" : undefined}
              allowEmpty={field.name === "table_id"}
            />
          ))}

          {bringsPlusOne && (
            <section className="partner-details">
              <div className="partner-heading">
                <h3>Plus-one details</h3>
                <p>They will be added as a guest and seated with you.</p>
              </div>
              <PersonFields values={plusOne} onChange={(name, value) => setPlusOne((current) => ({ ...current, [name]: value }))} />
            </section>
          )}

          {isGuests && record && partner && (
            <section className="partner-details">
              <div className="partner-heading">
                <h3>Plus-one</h3>
                <p>{isCouple(record.guest_type) ? "Each other's plus-one" : `Paired with ${partner.name}`}.</p>
              </div>
              {isCouple(record.guest_type) ? (
                <div className="couple-edit-grid">
                  <Control
                    field={{ name: "couple_partner_name", label: `${partner.guest_type === "bride" ? "Bride" : "Groom"} name`, required: true }}
                    value={coupleValues.name}
                    onChange={(value) => setCoupleValues((current) => ({ ...current, name: value }))}
                  />
                  <Control
                    field={{ name: "couple_partner_menu_type", label: "Menu", kind: "select", choices: partnerMenuChoices, required: true }}
                    value={coupleValues.menu_type}
                    onChange={(value) => setCoupleValues((current) => ({ ...current, menu_type: value }))}
                  />
                  <Control
                    field={{ name: "couple_partner_phone", label: "Phone", kind: "tel" }}
                    value={coupleValues.phone}
                    onChange={(value) => setCoupleValues((current) => ({ ...current, phone: value }))}
                  />
                  <p className="couple-rsvp-fixed"><span>RSVP</span><strong>Yes</strong></p>
                </div>
              ) : (
                <button className="button button-secondary" type="button" onClick={unlinkPartner}>
                  Unlink guests
                </button>
              )}
            </section>
          )}

          {isGuests && record && !partner && (
            <section className="partner-details">
              <div className="partner-heading">
                <h3>Plus-one</h3>
                <p>
                  {isCouple(record.guest_type)
                    ? `Add the ${record.guest_type === "bride" ? "groom" : "bride"} or select the existing one.`
                    : "Add a new guest or select someone already on the list."}{" "}
                  Type and side will stay aligned with this guest.
                </p>
              </div>
              <div className="partner-mode-toggle" role="radiogroup" aria-label="Plus-one entry method">
                {(["existing", "new"] as const).map((mode) => (
                  <label key={mode}>
                    <input type="radio" name="partner_mode" value={mode} checked={partnerMode === mode} onChange={() => setPartnerMode(mode)} />
                    <span>{mode === "existing" ? "Existing guest" : "New guest"}</span>
                  </label>
                ))}
              </div>
              {partnerMode === "existing" ? (
                <label className="form-field">
                  <span>Choose guest</span>
                  <select value={partnerGuestId} onChange={(event) => setPartnerGuestId(event.target.value)}>
                    <option value="">Select a guest</option>
                    {candidates.map((guest) => (
                      <option key={guest.id} value={guest.id}>{guest.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <NewPartnerFields values={newPartner} onChange={(name, value) => setNewPartner((current) => ({ ...current, [name]: value }))} />
              )}
            </section>
          )}
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button button-quiet" type="button" onClick={() => dialogRef.current?.close()}>Cancel</button>
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? "Saving..." : editing ? "Save changes" : "Save details"}
          </button>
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
      <Control field={{ name: "new_partner_name", label: "Full name", required: started }} value={values.name ?? ""} onChange={(value) => onChange("name", String(value))} />
      <Control
        field={{ name: "new_partner_menu_type", label: "Menu", kind: "select", choices: partnerMenuChoices, required: started }}
        value={values.menu_type ?? ""}
        onChange={(value) => onChange("menu_type", String(value))}
      />
      <Control field={{ name: "new_partner_phone", label: "Phone", kind: "tel" }} value={values.phone ?? ""} onChange={(value) => onChange("phone", String(value))} />
    </div>
  );
}

function findPartner(guest: ApiRecord, guests: ApiRecord[]): ApiRecord | undefined {
  if (guest.partner_id != null) return guests.find((other) => other.id === guest.partner_id);
  return guests.find((other) => other.partner_id === guest.id);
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
