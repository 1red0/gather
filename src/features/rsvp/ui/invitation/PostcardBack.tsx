"use client";

import { handwriting, handwrittenSize, hasCats } from "@/shared/appearance/vine-lines";
import { formatInvitationDate, formatPostmark } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import type { GuestCard } from "../../model/invitation-card";
import { Cats } from "../art/cats";
import { vars } from "../art/growth";
import { Wreath } from "../art/wreath";
import { dear, invite, share, Written } from "./words";

/** The handwritten words, cut into lines, and when each of them is written. */
export function noteOf(card: GuestCard) {
  const { size, paragraphs } = handwriting(
    [`${dear(card.guests)} ${card.guests.join(" & ")},`, invite(card), t("With love, {names}", { names: card.names })],
    0.72,
    0.6,
    0.09,
  );
  const count = paragraphs.flat().length;
  const pace = Math.min(0.5, 2.6 / count);
  const before = (index: number) => paragraphs.slice(0, index).flat().length;
  return {
    size,
    paragraphs: paragraphs.map((lines, index) =>
      lines.map((words, at) => ({ words, start: 0.8 + pace * (before(index) + at) })),
    ),
    /** When the last line is done. */
    written: 0.8 + count * pace,
  };
}

const Postmark = ({ date, start }: { date: string; start: number }) => {
  const [day, year] = formatPostmark(date);
  return (
    <svg className="inv-postmark" style={vars({ "--d": start })} viewBox="0 0 210 110" aria-hidden="true">
      <circle cx="55" cy="55" r="49" />
      <circle cx="55" cy="55" r="34" />
      {[30, 48, 66, 84].map((y, index) => (
        <path key={y} d={`M${106 + (index % 2) * 2},${y}q13-9 26,0t26,0t26,0t21-2`} />
      ))}
      <text x="55" y="52" fontSize="18">
        {day}
      </text>
      <text x="55" y="71" fontSize="17">
        {year}
      </text>
    </svg>
  );
};

/** What is under the note: a word from the cats, or the date. */
const underNote = ({ design, date }: GuestCard): string => {
  if (hasCats(design)) return t("P.S. The cats have already picked their outfits.");
  return date ? formatInvitationDate(date) : "";
};

/** The back of the postcard: a stamp, the postmark, and the note writing itself. */
export function PostcardBack({ card, note }: { card: GuestCard; note: ReturnType<typeof noteOf> }) {
  const under = underNote(card);
  return (
    <span className="inv-side inv-back">
      <span className="inv-stamp">
        <span>{hasCats(card.design) ? <Cats /> : <Wreath start={-20} />}</span>
      </span>
      {card.date && <Postmark date={card.date} start={note.written + 0.7} />}
      <span className="inv-note" style={{ fontSize: share(note.size) }}>
        {note.paragraphs.map((lines, index) => (
          <span key={index}>
            {lines.map(({ words, start }) => (
              <span key={start}>
                <Written start={start} lasts={0.6}>
                  {words}
                </Written>{" "}
              </span>
            ))}
          </span>
        ))}
      </span>
      <span className="inv-address" style={{ fontSize: share(handwrittenSize(under, 0.082, 0.71)) }}>
        <span>
          {under && (
            <Written start={note.written + 0.2} lasts={0.7}>
              {under}
            </Written>
          )}
        </span>
        <span />
      </span>
    </span>
  );
}
