"use client";

import { useState } from "react";

import type { Wedding } from "@/shared/domain/weddings";
import { t } from "@/shared/i18n";
import type { MenuAction } from "@/shared/ui/ActionsMenu";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SearchBox } from "@/shared/ui/SearchBox";

import { useOpenWedding } from "../hooks/useEnterWedding";
import type { StorageLimits } from "../hooks/useStorageLimits";
import { groupWeddings } from "../model/wedding-list";
import type { WeddingActions } from "../hooks/useWeddings";
import { WeddingCard } from "./WeddingCard";
import type { WeddingQuestion } from "./WeddingDialogs";
import { WeddingOffer } from "./WeddingOffer";

/** With fewer weddings than this, looking is quicker than searching. */
const SEARCH_FROM = 8;

/** What else can be done to a wedding, each after a question. */
function actionsFor(wedding: Wedding, hasStorage: boolean, onAsk: (question: WeddingQuestion) => void): MenuAction[] {
  const { role, member, mine, can_delete, offered_to } = wedding;
  const actions: Array<MenuAction | false> = [
    role === "admin" && { label: t("Rename"), onClick: () => onAsk({ about: "rename", wedding }) },
    { label: t("Download everything"), onClick: () => onAsk({ about: "download", wedding }) },
    hasStorage && { label: t("Change the storage limit"), onClick: () => onAsk({ about: "storage", wedding }) },
    can_delete && !offered_to && { label: t("Hand it over"), onClick: () => onAsk({ about: "handOver", wedding }) },
    member && !mine && { label: t("Leave"), onClick: () => onAsk({ about: "leave", wedding }) },
    can_delete && {
      label: wedding.cancelled_at === null ? t("Cancel the wedding") : t("The wedding is on again"),
      onClick: () => onAsk({ about: "cancel", wedding }),
    },
    can_delete && { label: t("Delete"), danger: true, onClick: () => onAsk({ about: "delete", wedding }) },
  ];
  return actions.filter((action) => action !== false);
}

/** The weddings by whose they are, with a search once there are many. */
export function WeddingLists({
  weddings,
  limits,
  actions,
  onAsk,
}: {
  weddings: Wedding[];
  actions: WeddingActions;
  limits: StorageLimits;
  onAsk: (question: WeddingQuestion) => void;
}) {
  const [search, setSearch] = useState("");
  const { busy, open } = useOpenWedding();
  const openId = usePlanner().wedding?.id;
  const { mine, shared, others } = groupWeddings(weddings, search, openId);
  const groups = [
    { id: "my-weddings", title: t("My events"), items: mine },
    { id: "shared-weddings", title: t("Other people's weddings"), items: shared },
    { id: "other-weddings", title: t("All the others"), items: others },
  ].filter(({ items }) => items.length > 0);

  return (
    <>
      {weddings.length >= SEARCH_FROM && (
        <SearchBox label={t("Search weddings")} placeholder={t("Name or owner")} value={search} onChange={setSearch} />
      )}
      {groups.length === 0 && (
        <p className="page-description" role="status">
          {t("No wedding matches the search.")}
        </p>
      )}
      {groups.map(({ id, title, items }) => (
        <section key={id} aria-labelledby={id}>
          <h2 className="wedding-list-title" id={id}>
            {title}
          </h2>
          <ul className="wedding-cards">
            {items.map((wedding) => (
              <WeddingCard
                key={wedding.id}
                wedding={wedding}
                isOpen={wedding.id === openId}
                busy={busy}
                storage={limits.ofWedding(wedding.id)}
                menu={actionsFor(wedding, limits.storage !== null, onAsk)}
                onOpen={() => void open(wedding.id)}
                offer={<WeddingOffer wedding={wedding} actions={actions} />}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
