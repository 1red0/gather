"use client";

import Link from "next/link";

import { storageSize } from "@/features/attachments/ui/StorageBar";
import { paletteColors } from "@/shared/appearance/palette";
import { formatDate } from "@/shared/client/format";
import type { StorageOverview } from "@/shared/domain/storage";
import type { Wedding } from "@/shared/domain/weddings";
import { t } from "@/shared/i18n";
import { ActionsMenu, type MenuAction } from "@/shared/ui/ActionsMenu";
import { NavIcon } from "@/shared/ui/Icons";

import { countdown } from "../model/wedding-list";

const ROLE_NAME: Record<Wedding["role"], string> = { admin: "Admin", editor: "Editor", viewer: "Viewer" };

/** A ribbon in the wedding's own colours. */
function Ribbon({ palette }: Pick<Wedding, "palette">) {
  const colours = paletteColors(palette);
  return (
    <span className="wedding-ribbon" aria-hidden="true">
      <span style={{ background: colours.forest }} />
      <span style={{ background: colours.leaf }} />
      <span style={{ background: colours.lime }} />
    </span>
  );
}

function WeddingFacts({
  wedding: { date, mine, owner, member, role },
  storage,
}: {
  wedding: Wedding;
  storage?: StorageOverview["weddings"][number] | undefined;
}) {
  const left = date && countdown(date);
  return (
    <>
      <p className="wedding-day">
        <NavIcon name="event" />
        {date ? formatDate(date) : t("No date yet")}
        {left && <span>{left}</span>}
      </p>
      {!mine && (
        <p className="wedding-owner">
          {owner ? t("Owner: {name}", { name: owner }) : t("No owner")}
          {member && <span className="tag">{t(ROLE_NAME[role])}</span>}
        </p>
      )}
      {storage && (
        <p className="wedding-owner">
          {t("Storage: {used} of {limit}", { used: storageSize(storage.used), limit: storageSize(storage.limit) })}
        </p>
      )}
    </>
  );
}

/** One wedding: its colours, name and day, one button to open it and the rest in a menu. */
export function WeddingCard({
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
  storage?: StorageOverview["weddings"][number] | undefined;
  actions: MenuAction[];
  onOpen: () => void;
}) {
  return (
    <li className={`wedding-card${isOpen ? " is-open" : ""}`} aria-label={wedding.name}>
      <Ribbon palette={wedding.palette} />
      <div className="wedding-card-heading">
        <h3>{wedding.name}</h3>
        <ActionsMenu label={t("More for {name}", { name: wedding.name })} actions={actions} />
      </div>
      <WeddingFacts wedding={wedding} storage={storage} />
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
