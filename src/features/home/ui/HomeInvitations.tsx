"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type RefObject } from "react";

import { demoWeddingDay } from "@/features/demo/model/demo-wedding";
import { INVITATION_DESIGNS, type InvitationDesign } from "@/shared/domain/enums";
import { translator, type Lang } from "@/shared/i18n";

import { CardDecor } from "@/shared/appearance/Look";
import {
  INVITATION_NAMES,
  InvitationPicture,
  InvitationPreview,
  SAMPLE_NAMES,
  type GuestCount,
  type SampleCard,
} from "@/features/rsvp/ui/InvitationPreview";

const Invitation = dynamic(() => import("@/features/rsvp/ui/Invitation").then((module) => module.Invitation), {
  ssr: false,
});

/** What stands in the page's first frame. */
const FIRST: InvitationDesign = "flower-heart";

/** True once the element is about to be seen: the drawings and their letters load only then. */
function useNear(target: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!target.current) return;
    const seen = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "200px" });
    seen.observe(target.current);
    return () => seen.disconnect();
  }, [target]);
  return near;
}

const sample = (design: InvitationDesign): SampleCard => ({
  design,
  names: SAMPLE_NAMES,
  message: null,
  date: demoWeddingDay(),
});

/** An invitation opened from the page, with the way to one's own at the end of the bar. */
function Opened({
  lang,
  design,
  startAtForm,
  onClose,
}: {
  lang: Lang;
  design: InvitationDesign;
  startAtForm?: boolean;
  onClose: () => void;
}) {
  const t = translator(lang);
  const [count, setCount] = useState<GuestCount>(1);
  return (
    <InvitationPreview
      card={sample(design)}
      count={count}
      startAtForm={startAtForm}
      onCount={setCount}
      onClose={onClose}
    >
      <a className="button button-primary" href="/sign-up">
        {t("Make an account")}
      </a>
    </InvitationPreview>
  );
}

/** The first thing on the page: a guest's invitation, playing. Its own button opens the answer form, as on a real link. */
export function PlayingInvitation({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const frame = useRef<HTMLDivElement>(null);
  const near = useNear(frame);
  const [plays, setPlays] = useState(0);
  const [answering, setAnswering] = useState(false);
  return (
    <figure className="home-invitation">
      <div className="home-invitation-card">
        <div className="home-invitation-frame" ref={frame}>
          {near && (
            <Invitation
              key={plays}
              inPage
              card={{ ...sample(FIRST), guests: ["Maria Popescu"] }}
              onAnswer={() => setAnswering(true)}
            />
          )}
        </div>
        <CardDecor />
      </div>
      <figcaption>
        {t("What Maria, an invented guest, sees when she opens her link.")}{" "}
        <button type="button" onClick={() => setPlays((count) => count + 1)}>
          {t("Play again")}
        </button>
      </figcaption>
      {answering && <Opened lang={lang} design={FIRST} startAtForm onClose={() => setAnswering(false)} />}
    </figure>
  );
}

/** All the drawings: each opens whole, with the form after it. */
export function InvitationGallery({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const list = useRef<HTMLUListElement>(null);
  const near = useNear(list);
  const [open, setOpen] = useState<InvitationDesign | null>(null);
  return (
    <>
      <ul className="invitation-picker home-gallery" ref={list}>
        {INVITATION_DESIGNS.map((design) => (
          <li key={design}>
            <button type="button" onClick={() => setOpen(design)}>
              {near ? <InvitationPicture card={sample(design)} count={1} /> : <span className="invitation-picture" />}
              {t(INVITATION_NAMES[design])}
            </button>
          </li>
        ))}
      </ul>
      {open && <Opened lang={lang} design={open} onClose={() => setOpen(null)} />}
    </>
  );
}
