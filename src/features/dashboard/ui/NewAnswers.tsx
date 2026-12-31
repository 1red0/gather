"use client";

import { useState } from "react";

import { formatDate, isoDay } from "@/shared/client/format";
import type { Guest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { NEW_FOR_DAYS, newAnswers, type NewAnswer, type Said } from "../model/new-answers";

/** How many show before the rest is asked for. */
const SHOWN = 5;

const saidText = (said: Said): string =>
  ({ yes: t("Coming"), ceremony: t("Ceremony only"), no: t("Not coming") })[said];

function AnswerLine({ answer: { at, guests, message } }: { answer: NewAnswer }) {
  return (
    <li>
      {guests.map(({ guest, said }) => (
        <p key={guest.id}>
          <strong>{guest.name}</strong>
          <span className={`answer-said said-${said}`}>{saidText(said)}</span>
          {guest.children_count > 0 && <small>{tn(guest.children_count, "+{n} child", "+{n} children")}</small>}
          {guest.diet && <span className="guest-diet">{guest.diet}</span>}
        </p>
      ))}
      {message && <blockquote className="guest-message-full">{message}</blockquote>}
      <small>{formatDate(isoDay(new Date(at)))}</small>
    </li>
  );
}

/** Who answered on their link these days, and what they wrote; nothing while nobody did. */
export function NewAnswers({ guests, today }: { guests: Guest[]; today: string }) {
  const [all, setAll] = useState(false);
  const answers = newAnswers(guests, today);
  const more = answers.length - SHOWN;
  if (!answers.length) return null;
  return (
    <section className="insight-panel">
      <PanelHeading
        eyebrow={t("IN THE LAST {n} DAYS", { n: NEW_FOR_DAYS })}
        icon="invitations"
        title={t("New answers ({n})", { n: answers.length })}
        aside={<PlannerLink href="/guests">{t("View guests")}</PlannerLink>}
      />
      <ul className="new-answers">
        {(all ? answers : answers.slice(0, SHOWN)).map((answer) => (
          <AnswerLine key={answer.at} answer={answer} />
        ))}
      </ul>
      {more > 0 && (
        <button className="link-button" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("Show fewer") : tn(more, "{n} more", "{n} more items")}
        </button>
      )}
    </section>
  );
}
