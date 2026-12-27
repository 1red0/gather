"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";

import { api } from "@/lib/client/api";
import { fileSize } from "@/lib/client/attachments";
import { MAX_STORAGE_MB, MB, givenAway, mostToGive, type StorageOverview, type WeddingStorage } from "@/lib/domain/storage";
import { locale, t, tServer } from "@/lib/i18n";

import { usePlanner } from "./PlannerContext";
import { SmallDialog } from "./SmallDialog";

export const storageSize = (bytes: number) => (bytes > 0 ? fileSize(bytes, locale()) : "0 MB");

/** How full it is, with the figures under it. */
function StorageBar({ used, total, figures }: { used: number; total: number; figures: Array<[label: string, bytes: number]> }) {
  const percent = total > 0 ? Math.min(100, (used / total) * 100) : 100;
  return (
    <>
      <div className={`cost-track${percent === 100 ? " is-full" : ""}`} aria-hidden="true">
        <span style={{ "--bar-width": `${percent}%` } as CSSProperties} />
      </div>
      <dl className="storage-figures">
        {figures.map(([label, bytes]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{storageSize(Math.max(0, bytes))}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** The open wedding's space for receipts, for its admins, and who to ask for more. */
export function WeddingStoragePanel() {
  const { isMaster, wedding } = usePlanner();
  const [storage, setStorage] = useState<WeddingStorage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<WeddingStorage>("/api/v1/storage")
      .then((loaded) => !cancelled && setStorage(loaded))
      .catch((failure) => !cancelled && setError(tServer((failure as Error).message)));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!storage && !error) return null;
  return (
    <section className="insight-panel settings-panel" aria-labelledby="storage-title">
      <div className="panel-heading">
        <h2 id="storage-title">{t("Storage for receipts")}</h2>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {storage && (
        <>
          <StorageBar
            used={storage.used}
            total={storage.limit}
            figures={[[t("Used"), storage.used], [t("Remaining"), storage.limit - storage.used], [t("Total"), storage.limit]]}
          />
          {storage.removed > 0 && (
            <small className="field-hint">{t("{size} of it is removed files, kept for a while so they can be brought back.", { size: storageSize(storage.removed) })}</small>
          )}
          <p className="storage-more">
            {isMaster ? (
              <Link href="/weddings">{t("Change each wedding's limit on the Weddings page")}</Link>
            ) : storage.contact_email ? (
              <>
                {t("Need more space? Write how much you need to")}{" "}
                <a href={`mailto:${storage.contact_email}?subject=${encodeURIComponent(t("More storage for {name}", { name: wedding?.name ?? "" }))}`}>{storage.contact_email}</a>
              </>
            ) : (
              t("Need more space? Ask whoever runs the app.")
            )}
          </p>
        </>
      )}
    </section>
  );
}

/** The master account's view: how much the whole app has left, and how much of it isn't promised to a wedding yet. */
export function StorageOverviewPanel({ overview, onChange }: { overview: StorageOverview; onChange: () => void }) {
  const given = givenAway(overview);
  return (
    <section className="insight-panel storage-overview" aria-labelledby="storage-overview-title">
      <div className="panel-heading">
        <h2 id="storage-overview-title">{t("Storage for receipts")}</h2>
        <button className="button button-secondary" type="button" onClick={onChange}>{t("Change the total")}</button>
      </div>
      <StorageBar
        used={overview.used}
        total={overview.total}
        figures={[
          [t("Used"), overview.used],
          [t("Remaining"), overview.total - overview.used],
          [t("Total"), overview.total],
          [t("Given to weddings"), given],
          [t("Left to give"), overview.total - given],
        ]}
      />
      {given > overview.total && (
        <p className="field-hint" role="status">{t("The weddings' limits add up to more than the total, so it can fill up before each of them reaches its own.")}</p>
      )}
    </section>
  );
}

/** Asks for a number of MB. `notes` says what the typed one would mean. */
function MegabytesDialog({ title, label, hint, before, max, notes, onSave, onClose }: {
  title: string;
  label: string;
  hint: ReactNode;
  before: number;
  max: number;
  notes: (typed: number) => Array<string | false>;
  onSave: (typed: number) => Promise<void>;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState(String(before));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const value = Number(typed);
  const valid = Number.isInteger(value) && value >= 1 && value <= max;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!valid) return setError(t("Fill in a whole number from 1 to {n}.", { n: max }));
    setSaving(true);
    setError(null);
    try {
      await onSave(value);
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setSaving(false);
    }
  }

  return (
    <SmallDialog title={title} isDirty={() => saving || typed !== String(before)} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={save}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{label}</span>
            <input name="megabytes" type="number" inputMode="numeric" min={1} max={max} step={1} value={typed} aria-invalid={error !== null || undefined} onChange={(event) => setTyped(event.target.value)} />
            <small className="field-hint">{hint}</small>
          </label>
          <div className="storage-notes" role="status">
            {valid && notes(value).map((note) => note && <p className="inline-notice" key={note}>{note}</p>)}
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>{t("Cancel")}</button>
            <button className="button button-primary" type="submit" disabled={saving || typed === String(before)} aria-busy={saving}>{t("Save")}</button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}

const nothingDeleted = (used: number) => t("{size} is already used. Nothing is deleted, but no more files can be added.", { size: storageSize(used) });

/** Changes a wedding's limit, and says how much it can be given. */
export function StorageLimitDialog({ wedding, overview, onSave, onClose }: {
  wedding: { id: number; name: string };
  overview: StorageOverview;
  onSave: (limitMb: number) => Promise<void>;
  onClose: () => void;
}) {
  const { used, limit } = overview.weddings.find(({ id }) => id === wedding.id) ?? { used: 0, limit: 0 };
  const most = mostToGive(overview, wedding.id);
  const total = Math.floor(overview.total / MB);
  return (
    <MegabytesDialog
      title={t("Storage of {name}", { name: wedding.name })}
      label={t("Limit, in MB")}
      hint={
        most > 0
          ? t("You can give it up to {most} MB: the total of {total} MB, less what the other weddings have.", { most, total })
          : t("The other weddings already have the whole total of {total} MB. Lower one of their limits to make room.", { total })
      }
      before={Math.round(limit / MB)}
      max={total}
      notes={(typed) => [
        most > 0 && typed > most && t("This is more than is left to give: the storage can fill up before this wedding reaches its limit."),
        typed * MB < used && nothingDeleted(used),
      ]}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

/** Changes the total, for after the plan at Vercel changes. */
export function StorageTotalDialog({ overview, onSave, onClose }: { overview: StorageOverview; onSave: (totalMb: number) => Promise<void>; onClose: () => void }) {
  return (
    <MegabytesDialog
      title={t("Total storage")}
      label={t("Total, in MB")}
      hint={t("Keep it below what your Vercel plan allows (1 GB on the free one). On the free plan, going over blocks every receipt for 30 days.")}
      before={Math.round(overview.total / MB)}
      max={MAX_STORAGE_MB}
      notes={(typed) => [typed * MB < overview.used && nothingDeleted(overview.used)]}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

export const saveStorageLimit = (wedding: number, limit_mb: number) => api<StorageOverview>(`/api/v1/weddings/${wedding}/storage`, { method: "PUT", body: { limit_mb } });
export const saveStorageTotal = (total_mb: number) => api<StorageOverview>("/api/v1/storage/overview", { method: "PUT", body: { total_mb } });
