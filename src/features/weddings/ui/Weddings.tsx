"use client";

import Link from "next/link";
import { useState } from "react";

import { api } from "@/shared/client/api";
import { daysUntil, formatDate } from "@/shared/client/format";
import { matchesSearch } from "@/features/guests/model/guest-search";
import { showAppearance } from "@/shared/appearance/theme";
import { MB, type StorageOverview } from "@/shared/domain/storage";
import type { OwnWeddingLimit } from "@/shared/domain/wedding-limit";
import type { OpenedWedding, Wedding } from "@/shared/domain/weddings";
import { t, tn } from "@/shared/i18n";
import { paletteColors } from "@/shared/appearance/palette";
import { leaveFor } from "@/shared/client/leave";

import { ActionsMenu, type MenuAction } from "@/shared/ui/ActionsMenu";
import { NavIcon } from "@/shared/ui/Icons";
import { Loading } from "@/shared/ui/Loading";
import { EmptyArt } from "@/shared/appearance/Look";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SearchBox } from "@/shared/ui/SearchBox";
import { ConfirmDialog, SmallDialog } from "@/shared/ui/SmallDialog";
import {
  StorageLimitDialog,
  StorageOverviewPanel,
  StorageTotalDialog,
  saveStorageLimit,
  saveStorageTotal,
  storageSize,
} from "@/features/attachments/ui/Storage";
import { useToast } from "@/shared/ui/Toast";
import { useToastAction } from "@/shared/hooks/useAction";
import { useErrorToast, useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { useSaving } from "@/shared/hooks/useSaving";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

const ROLE_NAME: Record<Wedding["role"], string> = { admin: "Admin", editor: "Editor", viewer: "Viewer" };

/** With fewer weddings than this, looking is quicker than searching. */
const SEARCH_FROM = 8;

/** Full page loads, so nothing of the wedding that was open stays on the screen. */
function enter({ palette, look, lettering, material }: OpenedWedding) {
  showAppearance(palette, look, lettering, material);
  return leaveFor("/dashboard");
}

/** The person's weddings: the ones they made and the ones shared with them, and for the master account all the others; one of them is open. */
export function Weddings() {
  const showToast = useToast();
  const { username, isMaster, wedding: open, reloadAccount } = usePlanner();
  const sayUndo = useUndoToast();
  const { data: weddings, setData: setWeddings, error, reload } = useLoaded<Wedding[]>("/api/v1/weddings");
  const {
    data: storage,
    setData: setStorage,
    error: storageError,
    reload: reloadStorage,
  } = useLoaded<StorageOverview>(isMaster ? "/api/v1/storage/overview" : null);
  const { data: ownLimit, error: limitError } = useLoaded<OwnWeddingLimit>("/api/v1/weddings/limit");
  useErrorToast(storageError ?? limitError);
  const [search, setSearch] = useState("");
  const { busy, run } = useToastAction();
  const [asking, setAsking] = useState<
    { about: "new" | "total" } | { about: "rename" | "storage" | "leave" | "delete"; wedding: Wedding } | null
  >(null);

  /** Set once they own as many weddings as they may. */
  const reached =
    ownLimit !== null && ownLimit.limit !== null && (weddings ?? []).filter(({ mine }) => mine).length >= ownLimit.limit
      ? ownLimit
      : null;

  const limitOf = (id: number) => Math.round((storage?.weddings.find((other) => other.id === id)?.limit ?? 0) / MB);

  /** Saves a limit or the total, in MB, with Undo. */
  async function saveStorage(
    save: (mb: number) => Promise<StorageOverview>,
    mb: number,
    before: number,
    message: string,
  ) {
    setStorage(await save(mb));
    setAsking(null);
    sayUndo(message, async () => setStorage(await save(before)));
  }

  const openIt = (wedding: Wedding) =>
    run(async () => enter(await api<OpenedWedding>(`/api/v1/weddings/${wedding.id}/open`, { method: "POST" })));

  async function saveName(id: number, name: string) {
    const saved = await api<Wedding>(`/api/v1/weddings/${id}`, { method: "PATCH", body: { name } });
    setWeddings((current) => current && current.map((other) => (other.id === saved.id ? saved : other)));
    if (saved.id === open?.id) reloadAccount();
  }

  async function rename(wedding: Wedding, name: string) {
    await saveName(wedding.id, name);
    setAsking(null);
    sayUndo(t("Wedding renamed."), () => saveName(wedding.id, wedding.name));
  }

  /** After leaving or deleting one: the open one is gone, so another opens. */
  function gone(wedding: Wedding, message: string) {
    if (wedding.id === open?.id) return window.location.reload();
    setWeddings((current) => current && current.filter((other) => other.id !== wedding.id));
    setAsking(null);
    showToast(message);
    reloadAccount();
    // It gives its space back.
    reloadStorage();
  }

  async function leave(wedding: Wedding) {
    await api(`/api/v1/weddings/${wedding.id}/leave`, { method: "POST" });
    if (isMaster) {
      // Still theirs to open, with the others.
      setWeddings(
        (current) => current && current.map((other) => (other.id === wedding.id ? { ...other, member: false } : other)),
      );
      setAsking(null);
      return showToast(t("You left {name}.", { name: wedding.name }));
    }
    gone(wedding, t("You left {name}.", { name: wedding.name }));
  }

  const actionsOf = (wedding: Wedding): MenuAction[] => [
    ...(wedding.role === "admin"
      ? [{ label: t("Rename"), onClick: () => setAsking({ about: "rename", wedding }) }]
      : []),
    ...(storage
      ? [{ label: t("Change the storage limit"), onClick: () => setAsking({ about: "storage", wedding }) }]
      : []),
    ...(wedding.member && !wedding.mine
      ? [{ label: t("Leave"), onClick: () => setAsking({ about: "leave", wedding }) }]
      : []),
    ...(wedding.can_delete
      ? [{ label: t("Delete"), danger: true, onClick: () => setAsking({ about: "delete", wedding }) }]
      : []),
  ];

  const list = (title: string, items: Wedding[], id: string) =>
    items.length > 0 && (
      <section aria-labelledby={id}>
        <h2 className="wedding-list-title" id={id}>
          {title}
        </h2>
        <ul className="wedding-cards">
          {items.map((wedding) => (
            <WeddingCard
              key={wedding.id}
              wedding={wedding}
              isOpen={wedding.id === open?.id}
              busy={busy}
              storage={storage?.weddings.find(({ id }) => id === wedding.id)}
              actions={actionsOf(wedding)}
              onOpen={() => openIt(wedding)}
            />
          ))}
        </ul>
      </section>
    );

  // The open one leads its group.
  const shown = (weddings ?? [])
    .filter(({ name, owner }) => matchesSearch(`${name} ${owner ?? ""}`, search))
    .sort((a, b) => Number(b.id === open?.id) - Number(a.id === open?.id));

  return (
    <section className="page-content" aria-labelledby="weddings-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("EVERY PLAN ON ITS OWN")}</p>
          <PageTitle id="weddings-title">{t("Weddings")}</PageTitle>
          <p className="page-description">{t("Each wedding has its own guests, budget, colours and members.")}</p>
        </div>
        <div className="heading-actions">
          <button className="button button-primary" type="button" onClick={() => setAsking({ about: "new" })}>
            <span aria-hidden="true">+</span> {t("New wedding")}
          </button>
        </div>
      </div>
      {weddings === null || username === null ? (
        <Loading error={error} onRetry={reload} />
      ) : weddings.length === 0 ? (
        <div className="empty-state list-frame">
          <EmptyArt />
          <h2>{t("You aren't part of any wedding")}</h2>
          <p>{t("Make a new one, or ask someone to add you to theirs.")}</p>
        </div>
      ) : (
        <div className="wedding-lists">
          {storage && <StorageOverviewPanel overview={storage} onChange={() => setAsking({ about: "total" })} />}
          {weddings.length >= SEARCH_FROM && (
            <SearchBox
              label={t("Search weddings")}
              placeholder={t("Name or owner")}
              value={search}
              onChange={setSearch}
            />
          )}
          {shown.length === 0 && (
            <p className="page-description" role="status">
              {t("No wedding matches the search.")}
            </p>
          )}
          {list(
            t("My events"),
            shown.filter((wedding) => wedding.mine),
            "my-weddings",
          )}
          {list(
            t("Shared with me"),
            shown.filter((wedding) => wedding.member && !wedding.mine),
            "shared-weddings",
          )}
          {list(
            t("All the others"),
            shown.filter((wedding) => !wedding.member),
            "other-weddings",
          )}
        </div>
      )}
      {asking?.about === "new" && reached && <LimitReachedDialog limit={reached} onClose={() => setAsking(null)} />}
      {asking?.about === "new" && !reached && <NewWeddingDialog onClose={() => setAsking(null)} />}
      {asking?.about === "rename" && (
        <NameDialog
          wedding={asking.wedding}
          title={t("Rename the wedding")}
          action={t("Save")}
          onSave={(name) => rename(asking.wedding, name)}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "storage" && storage && (
        <StorageLimitDialog
          wedding={asking.wedding}
          overview={storage}
          onSave={(mb) =>
            saveStorage(
              (limit) => saveStorageLimit(asking.wedding.id, limit),
              mb,
              limitOf(asking.wedding.id),
              t("Storage limit changed."),
            )
          }
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "total" && storage && (
        <StorageTotalDialog
          overview={storage}
          onSave={(mb) =>
            saveStorage(saveStorageTotal, mb, Math.round(storage.total / MB), t("Total storage changed."))
          }
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "leave" && (
        <ConfirmDialog
          title={t("Leave {name}?", { name: asking.wedding.name })}
          text={
            isMaster
              ? t("You are no longer one of its members. As the master account you can still open it.")
              : t(
                  "You no longer see this wedding. To come back, one of its admins has to add you again. What you changed in the plan stays.",
                )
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
          text={t(
            "Its guests, tables, budget, receipts and history are deleted for everyone, and RSVP links stop working. This can't be undone.",
          )}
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

/** How far away the day is; nothing once it has passed. */
function countdown(date: string): string | null {
  const days = daysUntil(date);
  if (days < 0) return null;
  return days === 0 ? t("Today") : tn(days, "In {n} day", "In {n} days");
}

/** One wedding: a ribbon in its own colours, its name and day, one button to open it and the rest in a menu. */
function WeddingCard({
  wedding,
  isOpen,
  busy,
  storage,
  actions,
  onOpen,
}: {
  wedding: Wedding;
  isOpen: boolean;
  busy: boolean;
  storage?: StorageOverview["weddings"][number];
  actions: MenuAction[];
  onOpen: () => void;
}) {
  const colours = paletteColors(wedding.palette);
  const left = wedding.date && countdown(wedding.date);
  return (
    <li className={`wedding-card${isOpen ? " is-open" : ""}`} aria-label={wedding.name}>
      <span className="wedding-ribbon" aria-hidden="true">
        <span style={{ background: colours.forest }} />
        <span style={{ background: colours.leaf }} />
        <span style={{ background: colours.lime }} />
      </span>
      <div className="wedding-card-heading">
        <h3>{wedding.name}</h3>
        <ActionsMenu label={t("More for {name}", { name: wedding.name })} actions={actions} />
      </div>
      <p className="wedding-day">
        <NavIcon name="event" />
        {wedding.date ? formatDate(wedding.date) : t("No date yet")}
        {left && <span>{left}</span>}
      </p>
      {!wedding.mine && (
        <p className="wedding-owner">
          {wedding.owner ? t("Owner: {name}", { name: wedding.owner }) : t("No owner")}
          {wedding.member && <span className="tag">{t(ROLE_NAME[wedding.role])}</span>}
        </p>
      )}
      {storage && (
        <p className="wedding-owner">
          {t("Storage: {used} of {limit}", { used: storageSize(storage.used), limit: storageSize(storage.limit) })}
        </p>
      )}
      <div className="wedding-card-foot">
        {isOpen ? (
          <>
            <span className="status-pill">{t("Open now")}</span>
            <Link className="button button-primary" href="/dashboard">
              {t("Go to the plan")}
            </Link>
          </>
        ) : (
          <button className="button button-secondary" type="button" disabled={busy} onClick={onOpen}>
            {t("Open")}
          </button>
        )}
      </div>
    </li>
  );
}

const NAME_LENGTH = 80;

/** In place of the form, so nobody fills it in to be refused. */
function LimitReachedDialog({
  limit: { limit, contact_email },
  onClose,
}: {
  limit: OwnWeddingLimit;
  onClose: () => void;
}) {
  return (
    <SmallDialog title={t("New wedding")} onClose={onClose}>
      {(close) => (
        <div className="member-form">
          <p className="page-description">
            {t(
              "Your account has reached its limit of weddings ({n}). To make another, delete one or hand it over to one of its members.",
              { n: limit ?? 0 },
            )}
          </p>
          <p className="storage-more">
            {contact_email ? (
              <>
                {t("Need more weddings? Write to")}{" "}
                <a href={`mailto:${contact_email}?subject=${encodeURIComponent(t("More weddings"))}`}>
                  {contact_email}
                </a>
              </>
            ) : (
              t("Need more weddings? Ask whoever runs the app.")
            )}
          </p>
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Close")}
            </button>
          </div>
        </div>
      )}
    </SmallDialog>
  );
}

function NewWeddingDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const { error, saving, submit } = useSaving(async () => {
    if (!name.trim()) throw new Error(t("Give the wedding a name."));
    await enter(await api<OpenedWedding>("/api/v1/weddings", { method: "POST", body: { name, date: date || null } }));
  });
  return (
    <SmallDialog title={t("New wedding")} isDirty={() => saving || name.trim() !== "" || date !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <label className={`form-field${error && !name.trim() ? " is-invalid" : ""}`}>
            <span>{t("Name")}</span>
            <input
              name="name"
              value={name}
              maxLength={NAME_LENGTH}
              autoComplete="off"
              aria-invalid={(error !== null && !name.trim()) || undefined}
              onChange={(event) => setName(event.target.value)}
            />
            <small className="field-hint">{t("For example the couple's names. Guests don't see it.")}</small>
          </label>
          <label className="form-field">
            <span>{t("Date")}</span>
            <input name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            <small className="field-hint">{t("You can set or change it later, on the event page.")}</small>
          </label>
          <ErrorMessage error={error} />
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
              {t("Create")}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}

/** Asks for the wedding's name: a new one, or the same again to delete it. */
function NameDialog({
  wedding,
  title,
  text,
  action,
  deleting = false,
  onSave,
  onClose,
}: {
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
            <input
              name="name"
              value={name}
              maxLength={NAME_LENGTH}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <ErrorMessage error={error} />
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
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
