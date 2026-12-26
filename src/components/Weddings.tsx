"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { formatDate } from "@/lib/client/format";
import { showPalette } from "@/lib/client/theme";
import type { OpenedWedding, Wedding } from "@/lib/domain/weddings";
import { t, tServer } from "@/lib/i18n";

import { Loading } from "./Loading";
import { usePlanner } from "./PlannerContext";
import { ConfirmDialog, SmallDialog } from "./SmallDialog";
import { useToast } from "./Toast";

const ROLE_NAME: Record<Wedding["role"], string> = { admin: "Admin", editor: "Editor", viewer: "Viewer" };

/** Full page loads, so nothing of the wedding that was open stays on the screen. */
function enter({ palette }: OpenedWedding) {
  showPalette(palette);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/dashboard");
}

/** The person's weddings: the ones they made and the ones shared with them, and for the master account all the others; one of them is open. */
export function Weddings() {
  const showToast = useToast();
  const { username, isMaster, wedding: open, reloadAccount } = usePlanner();
  const [weddings, setWeddings] = useState<Wedding[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<{ about: "new" } | { about: "rename" | "leave" | "delete"; wedding: Wedding } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<Wedding[]>("/api/v1/weddings")
      .then((loaded) => !cancelled && setWeddings(loaded))
      .catch((error) => !cancelled && showToast(tServer((error as Error).message), true));
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  async function openIt(wedding: Wedding) {
    setBusy(true);
    try {
      enter(await api<OpenedWedding>(`/api/v1/weddings/${wedding.id}/open`, { method: "POST" }));
    } catch (error) {
      showToast(tServer((error as Error).message), true);
      setBusy(false);
    }
  }

  async function rename(wedding: Wedding, name: string, undoing = false) {
    const saved = await api<Wedding>(`/api/v1/weddings/${wedding.id}`, { method: "PATCH", body: { name } });
    setWeddings((current) => current && current.map((other) => (other.id === saved.id ? saved : other)));
    setAsking(null);
    if (saved.id === open?.id) reloadAccount();
    if (undoing) return showToast(t("Change undone."));
    const undo = () => rename(saved, wedding.name, true).catch((error) => showToast(tServer((error as Error).message), true));
    showToast(t("Wedding renamed."), false, { label: t("Undo"), onClick: undo });
  }

  /** After leaving or deleting one: the open one is gone, so another opens. */
  function gone(wedding: Wedding, message: string) {
    if (wedding.id === open?.id) return window.location.reload();
    setWeddings((current) => current && current.filter((other) => other.id !== wedding.id));
    setAsking(null);
    showToast(message);
    reloadAccount();
  }

  async function leave(wedding: Wedding) {
    await api(`/api/v1/weddings/${wedding.id}/leave`, { method: "POST" });
    if (isMaster) {
      // Still theirs to open, with the others.
      setWeddings((current) => current && current.map((other) => (other.id === wedding.id ? { ...other, member: false } : other)));
      setAsking(null);
      return showToast(t("You left {name}.", { name: wedding.name }));
    }
    gone(wedding, t("You left {name}.", { name: wedding.name }));
  }

  const list = (title: string, items: Wedding[], id: string) =>
    items.length > 0 && (
      <section aria-labelledby={id}>
        <h2 className="wedding-list-title" id={id}>{title}</h2>
        <ul className="wedding-list list-frame">
          {items.map((wedding) => (
            <li className="wedding" key={wedding.id} aria-label={wedding.name}>
              <div className="wedding-name">
                <strong>{wedding.name}</strong>
                {wedding.id === open?.id && <span className="status-pill is-open">{t("Open now")}</span>}
                {wedding.member && !wedding.mine && <span className="tag">{t(ROLE_NAME[wedding.role])}</span>}
                <small>
                  {[wedding.date ? formatDate(wedding.date) : t("No date yet"), !wedding.mine && wedding.owner && t("Owner: {name}", { name: wedding.owner })].filter(Boolean).join(" · ")}
                </small>
              </div>
              <div className="wedding-actions">
                {wedding.role === "admin" && <button className="action-button" type="button" onClick={() => setAsking({ about: "rename", wedding })}>{t("Rename")}</button>}
                {wedding.member && !wedding.mine && <button className="action-button" type="button" onClick={() => setAsking({ about: "leave", wedding })}>{t("Leave")}</button>}
                {wedding.can_delete && <button className="action-button delete" type="button" onClick={() => setAsking({ about: "delete", wedding })}>{t("Delete")}</button>}
                {wedding.id !== open?.id && <button className="button button-secondary" type="button" disabled={busy} onClick={() => openIt(wedding)}>{t("Open")}</button>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <section className="page-content" aria-labelledby="weddings-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("EVERY PLAN ON ITS OWN")}</p>
          <h1 id="weddings-title">{t("Weddings")}</h1>
          <p className="page-description">{t("Each wedding has its own guests, budget, colours and members.")}</p>
        </div>
        <div className="heading-actions">
          {isMaster && <Link className="button button-secondary" href="/accounts">{t("All accounts")}</Link>}
          <button className="button button-primary" type="button" onClick={() => setAsking({ about: "new" })}>
            <span aria-hidden="true">+</span> {t("New wedding")}
          </button>
        </div>
      </div>
      {weddings === null || username === null ? (
        <Loading />
      ) : weddings.length === 0 ? (
        <div className="empty-state list-frame">
          <h2>{t("You aren't part of any wedding")}</h2>
          <p>{t("Make a new one, or ask someone to add you to theirs.")}</p>
        </div>
      ) : (
        <div className="wedding-lists">
          {list(t("My events"), weddings.filter((wedding) => wedding.mine), "my-weddings")}
          {list(t("Shared with me"), weddings.filter((wedding) => wedding.member && !wedding.mine), "shared-weddings")}
          {list(t("All the others"), weddings.filter((wedding) => !wedding.member), "other-weddings")}
        </div>
      )}
      {asking?.about === "new" && <NewWeddingDialog onClose={() => setAsking(null)} />}
      {asking?.about === "rename" && <NameDialog wedding={asking.wedding} title={t("Rename the wedding")} action={t("Save")} onSave={(name) => rename(asking.wedding, name)} onClose={() => setAsking(null)} />}
      {asking?.about === "leave" && (
        <ConfirmDialog
          title={t("Leave {name}?", { name: asking.wedding.name })}
          text={
            isMaster
              ? t("You are no longer one of its members. As the master account you can still open it.")
              : t("You no longer see this wedding. To come back, one of its admins has to add you again. What you changed in the plan stays.")
          }
          action={t("Leave")}
          danger
          onConfirm={() => leave(asking.wedding)}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "delete" && (
        <NameDialog
          wedding={asking.wedding}
          title={t("Delete {name}?", { name: asking.wedding.name })}
          text={t("Its guests, tables, budget, receipts and history are deleted for everyone, and RSVP links stop working. This can't be undone.")}
          action={t("Delete for good")}
          deleting
          onSave={async (name) => {
            await api(`/api/v1/weddings/${asking.wedding.id}`, { method: "DELETE", body: { name } });
            gone(asking.wedding, t("{name} was deleted.", { name: asking.wedding.name }));
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </section>
  );
}

const NAME_LENGTH = 80;

/** A form in a small dialog that says what went wrong and stays open. */
function useSaving(save: () => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await save();
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setSaving(false);
    }
  }
  return { error, saving, submit };
}

function NewWeddingDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const { error, saving, submit } = useSaving(async () => {
    if (!name.trim()) throw new Error(t("Give the wedding a name."));
    enter(await api<OpenedWedding>("/api/v1/weddings", { method: "POST", body: { name, date: date || null } }));
  });
  return (
    <SmallDialog title={t("New wedding")} isDirty={() => saving || name.trim() !== "" || date !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <label className={`form-field${error && !name.trim() ? " is-invalid" : ""}`}>
            <span>{t("Name")}</span>
            <input name="name" value={name} maxLength={NAME_LENGTH} autoComplete="off" onChange={(event) => setName(event.target.value)} />
            <small className="field-hint">{t("For example the couple's names. Guests don't see it.")}</small>
          </label>
          <label className="form-field">
            <span>{t("Date")}</span>
            <input name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            <small className="field-hint">{t("You can set or change it later, on the event page.")}</small>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>{t("Cancel")}</button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>{t("Create")}</button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}

/** Asks for the wedding's name: a new one, or the same again to delete it. */
function NameDialog({ wedding, title, text, action, deleting = false, onSave, onClose }: {
  wedding: Wedding;
  title: string;
  text?: string;
  action: string;
  deleting?: boolean;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const before = deleting ? "" : wedding.name;
  const [name, setName] = useState(before);
  const typed = name.trim();
  const { error, saving, submit } = useSaving(() => onSave(typed));
  return (
    <SmallDialog title={title} isDirty={() => saving || (!deleting && name !== before)} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          {text && <p className="page-description">{text}</p>}
          <label className="form-field">
            <span>{deleting ? t("To confirm, type its name: {name}", { name: wedding.name }) : t("Name")}</span>
            <input name="name" value={name} maxLength={NAME_LENGTH} autoComplete="off" spellCheck={false} onChange={(event) => setName(event.target.value)} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>{t("Cancel")}</button>
            <button
              className={deleting ? "button button-secondary discard-button" : "button button-primary"}
              type="submit"
              disabled={saving || (deleting ? typed !== wedding.name : !typed || typed === wedding.name)}
              aria-busy={saving}
            >
              {action}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}
