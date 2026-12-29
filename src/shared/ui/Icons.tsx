/** One of the drawings in the icon library, in the colour of the text around it. */
export function NavIcon({ name }: { name: string }) {
  return (
    <svg className="nav-icon" aria-hidden="true">
      <use href={`#icon-${name}`} />
    </svg>
  );
}

/** A small category icon inside a badge. */
export function BadgeIcon({ name }: { name: string }) {
  return (
    <svg className="place-glyph" aria-hidden="true">
      <use href={`#icon-${name}`} />
    </svg>
  );
}
