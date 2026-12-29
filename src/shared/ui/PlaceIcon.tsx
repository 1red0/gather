import type { InvitationPlace } from "@/shared/client/event-details";

const PLACE_PATH: Record<InvitationPlace["kind"], string> = {
  restaurant:
    "M8 3h5l-.4 5a2.1 2.1 0 0 1-4.2 0zM10.5 10.2V18M8 18h5M14.5 5h4.5l-.4 4.5a1.9 1.9 0 0 1-3.8 0zM16.7 11.4V19M14.6 19h4.2",
  church: "M12 2.5v5M9.8 4.7h4.4M7 21v-8.5l5-4.5 5 4.5V21M4 21h16M10.3 21v-4a1.7 1.7 0 0 1 3.4 0v4",
  city_hall: "M3.5 9 12 4l8.5 5M5 9.5h14M6.5 11.5v6.5M10 11.5v6.5M14 11.5v6.5M17.5 11.5v6.5M4 20.5h16M5 18.5h14",
};

/**
 * A small drawing for each kind of place: wine glasses, a church, a columned City Hall.
 * In a coloured circle by default; `bare` draws only the line, for use inside a badge.
 */
export function PlaceIcon({ kind, bare = false }: { kind: InvitationPlace["kind"]; bare?: boolean }) {
  const drawing = (
    <svg viewBox="0 0 24 24" className={bare ? "place-glyph" : undefined} aria-hidden={bare || undefined}>
      <path d={PLACE_PATH[kind]} />
    </svg>
  );
  if (bare) return drawing;
  return (
    <span className={`place-icon place-${kind}`} aria-hidden="true">
      {drawing}
    </span>
  );
}
