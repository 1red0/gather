"use client";

import { useState } from "react";

import { StorageOverviewPanel } from "@/features/attachments/ui/StorageOverviewPanel";
import { EmptyArt } from "@/shared/appearance/Look";
import type { OwnWeddingLimit } from "@/shared/domain/wedding-limit";
import { useErrorToast, useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { useStorageLimits } from "../hooks/useStorageLimits";
import { useWeddings } from "../hooks/useWeddings";
import { reachedLimit } from "../model/wedding-list";
import { WeddingDialogs, type WeddingQuestion } from "./WeddingDialogs";
import { WeddingLists } from "./WeddingLists";

function NoWeddings() {
  return (
    <div className="empty-state list-frame">
      <EmptyArt />
      <h2>{t("You aren't part of any wedding")}</h2>
      <p>{t("Make a new one, or ask someone to add you to theirs.")}</p>
    </div>
  );
}

/** The person's weddings: the ones they made and the ones shared with them, and for the master account all the others; one of them is open. */
export function Weddings() {
  const { username, isMaster } = usePlanner();
  const limits = useStorageLimits(isMaster);
  // One that is gone gives its space back.
  const { weddings, error, reload, ...actions } = useWeddings(limits.reload);
  const { data: ownLimit, error: limitError } = useLoaded<OwnWeddingLimit>("/api/v1/weddings/limit");
  useErrorToast(limits.error ?? limitError);
  const [question, setQuestion] = useState<WeddingQuestion | null>(null);
  const { storage } = limits;

  return (
    <section className="page-content" aria-labelledby="weddings-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("EVERY PLAN ON ITS OWN")}</p>
          <PageTitle id="weddings-title">{t("Weddings")}</PageTitle>
          <p className="page-description">{t("Each wedding has its own guests, budget, colours and members.")}</p>
        </div>
        <div className="heading-actions">
          <button className="button button-primary" type="button" onClick={() => setQuestion({ about: "new" })}>
            <span aria-hidden="true">+</span> {t("New wedding")}
          </button>
        </div>
      </div>
      {(weddings === null || username === null) && <Loading error={error} onRetry={reload} />}
      {username !== null && weddings?.length === 0 && <NoWeddings />}
      {username !== null && weddings !== null && weddings.length > 0 && (
        <div className="wedding-lists">
          {storage && <StorageOverviewPanel overview={storage} onChange={() => setQuestion({ about: "total" })} />}
          <WeddingLists weddings={weddings} limits={limits} onAsk={setQuestion} />
        </div>
      )}
      {question && (
        <WeddingDialogs
          question={question}
          actions={actions}
          limits={limits}
          reached={reachedLimit(weddings ?? [], ownLimit)}
          onClose={() => setQuestion(null)}
        />
      )}
    </section>
  );
}
