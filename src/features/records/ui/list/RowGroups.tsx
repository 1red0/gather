import { useEffect, useRef, useState, type ReactNode } from "react";

import type { ApiRecord } from "@/shared/client/api";
import { useCards } from "@/shared/hooks/useCards";

/** Cards drawn and taken away together; an even number, for two in a row. */
const GROUP = 10;
/** Lists up to this long are drawn whole, a page of guests among them. */
const DRAWN_WHOLE = 40;
/** How tall a card is taken to be until it was drawn once. */
const CARD_HEIGHT = 350;
/** How far from the screen cards are drawn already. */
const NEAR = "1200px 0px";

/** Rows that are only drawn near the screen; elsewhere they leave as much room as they took. */
function RowGroup({ first, size, children }: { first: boolean; size: number; children: () => ReactNode }) {
  const body = useRef<HTMLTableSectionElement>(null);
  const [near, setNear] = useState(first);
  const [height, setHeight] = useState(size * CARD_HEIGHT);
  useEffect(() => {
    if (!body.current) return;
    const seen = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (!entry.isIntersecting) setHeight(entry.boundingClientRect.height);
        setNear(entry.isIntersecting);
      },
      { rootMargin: NEAR },
    );
    seen.observe(body.current);
    return () => seen.disconnect();
  }, []);
  return (
    <tbody ref={body} style={near ? undefined : { height }}>
      {near && children()}
    </tbody>
  );
}

/** The body of a list. A long one on a phone would freeze it at every tap if all its cards were drawn at once. */
export function RowGroups({ records, row }: { records: ApiRecord[]; row: (record: ApiRecord) => ReactNode }) {
  const cards = useCards();
  if (!cards || records.length <= DRAWN_WHOLE) return <tbody>{records.map(row)}</tbody>;
  const starts = Array.from({ length: Math.ceil(records.length / GROUP) }, (_, index) => index * GROUP);
  return starts.map((start) => {
    const group = records.slice(start, start + GROUP);
    return (
      <RowGroup key={start} first={start === 0} size={group.length}>
        {() => group.map(row)}
      </RowGroup>
    );
  });
}
