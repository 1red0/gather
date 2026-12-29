"use client";

import { createContext, type ReactNode, useContext } from "react";

import { coupleLines, fittingSize, guestLines } from "@/shared/appearance/vine-lines";
import { formatInvitationDate } from "@/shared/client/format";
import { t } from "@/shared/i18n";

import type { GuestCard } from "../../model/invitation-card";
import { vars } from "../art/growth";

export const share = (size: number) => `calc(var(--W) * ${size})`;

/** Words that appear as if written: from the left, over `lasts` seconds. */
export const Written = ({ start, lasts, children }: { start: number; lasts: number; children: ReactNode }) => (
  <span className="inv-written" style={vars({ "--d": start, "--t": lasts })}>
    {children}
  </span>
);

/** "Dear" for one guest or several, without the names: in Romanian it changes with their number. */
export const dear = (guests: string[]) =>
  (guests.length > 1 ? t("Dear {names}", { names: "" }) : t("Dear {name}", { name: "" })).trim();

export const invite = ({ message, guests }: GuestCard) =>
  message ??
  (guests.length > 1
    ? t("We're getting married and we'd love to have you both with us.")
    : t("We're getting married and we'd love to have you with us."));

/** Whether the page around the invitation has a title of its own; if not, the greeting is the title. */
export const InPage = createContext(false);

/** "Dear" and the guests' names, each on a line of its own. */
export function Greeting({
  guests,
  start,
  size,
  width,
}: {
  guests: string[];
  start: number;
  size: number;
  width: number;
}) {
  const inPage = useContext(InPage);
  const lines = guestLines(guests);
  const fitted = fittingSize(lines, lines.length > 1 ? size * 0.76 : size, width);
  const words = (
    <>
      <span style={{ fontSize: share(lines.length > 1 ? size * 0.7 : size * 0.82) }}>
        <Written start={start} lasts={0.6}>
          {dear(guests)}
        </Written>
      </span>{" "}
      {lines.map((line, index) => (
        <span key={index} style={{ fontSize: share(fitted) }}>
          <Written start={start + 0.5 + index * 0.6} lasts={1}>
            {line}
          </Written>
        </span>
      ))}
    </>
  );
  return inPage ? (
    <p className="inv-script inv-greeting">{words}</p>
  ) : (
    <h1 className="inv-script inv-greeting">{words}</h1>
  );
}

/** The couple on one line, then the date. */
export function Names({
  names,
  date,
  start,
  size = 0.116,
  width = 0.9,
}: {
  names: string;
  date: string | null;
  start: number;
  size?: number;
  width?: number;
}) {
  const fitted = fittingSize([names], size, width);
  return (
    <>
      <p className="inv-script inv-names" style={{ fontSize: share(fitted) }}>
        <Written start={start} lasts={1.2}>
          {names}
        </Written>
      </p>
      <WeddingDate date={date} start={start + 0.95} size={Math.min(size * 0.7, fitted)} />
    </>
  );
}

/** The couple's names one under the other, with a small "&" between. */
export function StackedNames({
  names,
  start,
  size,
  width,
}: {
  names: string;
  start: number;
  size: number;
  width: number;
}) {
  const lines = coupleLines(names);
  if (!lines)
    return (
      <p className="inv-script" style={{ fontSize: share(fittingSize([names], size, width)) }}>
        <Written start={start} lasts={1.4}>
          {names}
        </Written>
      </p>
    );
  const [first, and, second] = lines;
  const fitted = fittingSize([first, second], size, width);
  return (
    <p className="inv-script inv-stacked">
      <span style={{ fontSize: share(fitted) }}>
        <Written start={start} lasts={0.8}>
          {first}
        </Written>
      </span>{" "}
      <span style={{ fontSize: share(fitted * 0.52) }}>
        <Written start={start + 0.7} lasts={0.3}>
          {and}
        </Written>
      </span>{" "}
      <span style={{ fontSize: share(fitted) }}>
        <Written start={start + 0.9} lasts={0.8}>
          {second}
        </Written>
      </span>
    </p>
  );
}

export const WeddingDate = ({ date, start, size }: { date: string | null; start: number; size: number }) =>
  date && (
    <p className="inv-script inv-date" style={{ fontSize: share(size) }}>
      <Written start={start} lasts={0.8}>
        {formatInvitationDate(date)}
      </Written>
    </p>
  );

/** Greeting, names and date down the middle of the page. */
export function Letter({ card, start }: { card: GuestCard; start: number }) {
  return (
    <>
      <p className="visually-hidden">{card.names}</p>
      <Greeting guests={card.guests} start={start} size={0.088} width={0.62} />
      <div className="inv-gap" />
      <StackedNames names={card.names} start={start + 0.9} size={0.19} width={0.62} />
      <WeddingDate date={card.date} start={start + 2.5} size={0.08} />
    </>
  );
}
