/** SVG symbols used across the app; render once, reference with <NavIcon>. */
export function IconLibrary() {
  return (
    <svg className="icon-library" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <symbol id="icon-dashboard" viewBox="0 0 24 24">
        <rect x="3.5" y="3.5" width="7" height="7" rx="1" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1" />
      </symbol>
      <symbol id="icon-expenses" viewBox="0 0 24 24">
        <path d="M12 3v18M17 7.5c-.6-1.2-2-2-4.2-2-2.5 0-4.1 1.2-4.1 3s1.5 2.6 4.2 3.1 4.2 1.3 4.2 3.2-1.7 3.2-4.4 3.2c-2.2 0-3.9-.8-4.8-2.2" />
      </symbol>
      <symbol id="icon-guests" viewBox="0 0 24 24">
        <circle cx="9" cy="8" r="3.2" />
        <path d="M3.5 19v-1.3a5.5 5.5 0 0 1 11 0V19zM16 5.2a3.2 3.2 0 0 1 0 6.2M17 14a4.8 4.8 0 0 1 3.5 4.6V19h-3" />
      </symbol>
      <symbol id="icon-tables" viewBox="0 0 24 24">
        <path d="M4 8h16l-1.2 5H5.2L4 8zM7 13v6M17 13v6M3 19h18M8 5h8" />
      </symbol>
      <symbol id="icon-venues" viewBox="0 0 24 24">
        <path d="M3.5 20.5h17M5 20V8l7-4 7 4v12M9 20v-5h6v5M8.5 9.5h.1M12 9.5h.1M15.5 9.5h.1" />
      </symbol>
      <symbol id="icon-attire" viewBox="0 0 24 24">
        <path d="m9 4 3 2 3-2 3 3-2.2 3 2.7 9H5.5l2.7-9L6 7zM9 4l3 6 3-6M8 10h8" />
      </symbol>
      <symbol id="icon-decor" viewBox="0 0 24 24">
        <path d="M12 20c0-4.5-2.5-7-7-7 0 4.5 2.5 7 7 7zM12 20c0-7 3.3-11 8-11 0 5.5-3 9-8 11zM12 20V8M12 8c-2.8 0-4.5-1.8-4.5-4.5C10.2 3.5 12 5.2 12 8z" />
      </symbol>
      <symbol id="icon-entertainment" viewBox="0 0 24 24">
        <path d="M9 18V5l11-2v13M9 8l11-2M6 21a3 2.2 0 1 0 0-4.4A3 2.2 0 0 0 6 21zM17 19a3 2.2 0 1 0 0-4.4A3 2.2 0 0 0 17 19z" />
      </symbol>
      <symbol id="icon-photo" viewBox="0 0 24 24">
        <path d="M3.5 8h4l1.5-2h6l1.5 2h4v11h-17z" />
        <circle cx="12" cy="13.5" r="3.5" />
        <path d="M18 10h.1" />
      </symbol>
      <symbol id="icon-other" viewBox="0 0 24 24">
        <path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4zM9 8h6M9 11.5h6M9 15h3.5" />
      </symbol>
      <symbol id="icon-seating" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4" />
        <circle cx="12" cy="3.8" r="1.6" />
        <circle cx="12" cy="20.2" r="1.6" />
        <circle cx="3.8" cy="12" r="1.6" />
        <circle cx="20.2" cy="12" r="1.6" />
      </symbol>
      <symbol id="icon-tasks" viewBox="0 0 24 24">
        <path d="M9 6.5h11M9 12h11M9 17.5h11M3.8 6.5l1.2 1.2 2-2.4M3.8 12l1.2 1.2 2-2.4M4 17.5h2" />
      </symbol>
      <symbol id="icon-history" viewBox="0 0 24 24">
        <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 3.5V8H8M12 7.5V12l3 2" />
      </symbol>
      <symbol id="icon-settings" viewBox="0 0 24 24">
        <path d="M3.5 7.5h9M17.5 7.5h3M3.5 16.5h3M11.5 16.5h9" />
        <circle cx="15" cy="7.5" r="2.5" />
        <circle cx="9" cy="16.5" r="2.5" />
      </symbol>
      <symbol id="icon-event" viewBox="0 0 24 24">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path d="M3.5 10h17M8 3v4M16 3v4M12 13.2l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" />
      </symbol>
      <symbol id="icon-calendar" viewBox="0 0 24 24">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path d="M3.5 10h17M8 3v4M16 3v4M8 13.5h.1M12 13.5h.1M16 13.5h.1M8 17h.1M12 17h.1" />
      </symbol>
      <symbol id="icon-pin" viewBox="0 0 24 24">
        <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
        <circle cx="12" cy="10" r="2.4" />
      </symbol>
      <symbol id="icon-clock" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </symbol>
      <symbol id="icon-edit" viewBox="0 0 24 24">
        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" />
      </symbol>
      <symbol id="icon-eye" viewBox="0 0 24 24">
        <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
        <circle cx="12" cy="12" r="2.8" />
      </symbol>
      <symbol id="icon-trash" viewBox="0 0 24 24">
        <path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
      </symbol>
      <symbol id="icon-link" viewBox="0 0 24 24">
        <path d="M10 14a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7L12.4 6M14 10a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7l1.2-1.2" />
      </symbol>
      <symbol id="icon-download" viewBox="0 0 24 24">
        <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
      </symbol>
      <symbol id="icon-person" viewBox="0 0 24 24">
        <circle cx="12" cy="8" r="3.6" />
        <path d="M5.5 19.5v-1.2a6.5 6.5 0 0 1 13 0v1.2z" />
      </symbol>
      <symbol id="icon-members" viewBox="0 0 24 24">
        <circle cx="9.5" cy="8" r="3.2" />
        <path d="M12.5 13.2A5.5 5.5 0 0 0 4 17.7V19h7.5M14 16.8l2.3 2.3 4.2-4.8" />
      </symbol>
      <symbol id="icon-accounts" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="10" r="2.8" />
        <path d="M6.6 18.5a5.8 5.8 0 0 1 10.8 0" />
      </symbol>
      <symbol id="icon-more" viewBox="0 0 24 24">
        <circle cx="5.5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="18.5" cy="12" r="1" />
      </symbol>
      <symbol id="icon-paperclip" viewBox="0 0 24 24">
        <path d="m20 11.5-8.2 8.2a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.4a1.7 1.7 0 0 1-2.3-2.4l7.6-7.6" />
      </symbol>
      <symbol id="icon-rings" viewBox="0 0 24 24">
        <circle cx="9" cy="14" r="5.5" />
        <circle cx="15" cy="14" r="5.5" />
        <path d="M10.5 4.5 12 3l1.5 1.5L12 6.5z" />
      </symbol>
      <symbol id="icon-invitations" viewBox="0 0 24 24">
        <rect x="3.5" y="6" width="17" height="12.5" rx="1.5" />
        <path d="m3.8 6.8 8.2 6.4 8.2-6.4M12 15.6c-1.3-1-2.2-1.7-2.2-2.6a1.1 1.1 0 0 1 2.2-.3 1.1 1.1 0 0 1 2.2.3c0 .9-.9 1.6-2.2 2.6z" />
      </symbol>
      <symbol id="icon-beauty" viewBox="0 0 24 24">
        <circle cx="6.5" cy="17.5" r="2.5" />
        <circle cx="17.5" cy="17.5" r="2.5" />
        <path d="M8.5 16 19 4M15.5 16 5 4" />
      </symbol>
      <symbol id="icon-transport" viewBox="0 0 24 24">
        <path d="M4 16.5v-4l2-5h12l2 5v4zM4 12.5h16M3.5 16.5h17" />
        <circle cx="7.5" cy="17.5" r="1.8" />
        <circle cx="16.5" cy="17.5" r="1.8" />
      </symbol>
      <symbol id="icon-favors" viewBox="0 0 24 24">
        <path d="M4 9.5h16v3H4zM5.5 12.5h13v8h-13zM12 9.5v11M12 9.5c-1.5-3-5-3.6-5-1.5 0 1.3 2.4 1.5 5 1.5zM12 9.5c1.5-3 5-3.6 5-1.5 0 1.3-2.4 1.5-5 1.5z" />
      </symbol>
      <symbol id="icon-documents" viewBox="0 0 24 24">
        <path d="M14 3.5H6.5v17h11V7zM14 3.5V7h3.5M9 10.5h6M9 13.5h3" />
        <circle cx="14" cy="16.5" r="1.8" />
      </symbol>
      <symbol id="icon-dress" viewBox="0 0 24 24">
        <path d="M9.5 3v3.5L8 9.5l2 1.5-5 9.5h14l-5-9.5 2-1.5-1.5-3V3M9.5 6.5h5" />
      </symbol>
      <symbol id="icon-suit" viewBox="0 0 24 24">
        <path d="M8 3.5 4 6v14.5h16V6l-4-2.5M8 3.5 12 9l4-5.5M12 9v11.5M8 3.5 9.5 12 12 9l2.5 3L16 3.5M14.5 15h2" />
      </symbol>
      <symbol id="icon-shirt" viewBox="0 0 24 24">
        <path d="m8.5 3.5-5 3 2 4.5 2-1v10.5h9V10l2 1 2-4.5-5-3c-.5 1.5-1.8 2.5-3.5 2.5s-3-1-3.5-2.5zM12 6v13.5" />
      </symbol>
      <symbol id="icon-shoes" viewBox="0 0 24 24">
        <path d="M3.5 17.5V9l4 .5 3 4 6 1.5c2.3.6 4 1.6 4 2.5v1h-17zM3.5 15h17M7 9.5 9 7" />
      </symbol>
      <symbol id="icon-accessories" viewBox="0 0 24 24">
        <path d="M12 12 4 7.5v9zM12 12l8-4.5v9zM10.5 10.5h3v3h-3z" />
      </symbol>
      <symbol id="icon-jewelry" viewBox="0 0 24 24">
        <path d="M7 4h10l3.5 5L12 20.5 3.5 9zM3.5 9h17M9 4l-1.5 5L12 20.5 16.5 9 15 4" />
      </symbol>
      <symbol id="icon-alterations" viewBox="0 0 24 24">
        <path d="M19.5 4.5 8 16M17.5 4.5a1 1 0 1 0 2 2M8 16l-3.5 3.5M5 13c2-3 6-3 7-1s-1 4-3 3-1-4 3-6 7 0 7 3" />
      </symbol>
      <symbol id="icon-flowers" viewBox="0 0 24 24">
        <circle cx="12" cy="8" r="2" />
        <path d="M12 6c0-2 1-3 2.5-3S16 5 14 6.5M14 8c2 0 3 1 3 2.5S15 12 13.5 10M12 10c0 2-1 3-2.5 3S8 11 10 9.5M10 8C8 8 7 7 7 5.5S9 4 10.5 6M12 10v10.5M12 17c-1-2.5-3-3.5-5-3.5 0 2.5 2 3.5 5 3.5zM12 15.5c1-2 2.5-3 4.5-3 0 2.2-1.8 3-4.5 3z" />
      </symbol>
      <symbol id="icon-lighting" viewBox="0 0 24 24">
        <path d="M9 17.5h6M10 20.5h4M12 3a6 6 0 0 0-3.5 10.9c.4.3.5.8.5 1.3v2.3h5v-2.3c0-.5.2-1 .5-1.3A6 6 0 0 0 12 3z" />
      </symbol>
      <symbol id="icon-candles" viewBox="0 0 24 24">
        <path d="M8 11h8v9.5H8zM12 11V8.5M12 8.5c-1.3 0-2-1-2-2.2C10 4.8 12 3 12 3s2 1.8 2 3.3c0 1.2-.7 2.2-2 2.2zM5.5 20.5h13" />
      </symbol>
      <symbol id="icon-textiles" viewBox="0 0 24 24">
        <path d="M3.5 7h17v5H3.5zM5 12l-.5 8M19 12l.5 8M8 12v5.5M12 12v6.5M16 12v5.5" />
      </symbol>
      <symbol id="icon-tableware" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="5.5" />
        <circle cx="12" cy="12" r="2.8" />
        <path d="M3.5 4v5a1.5 1.5 0 0 0 1.5 1.5V20M5 4v6.5M6.5 4v5A1.5 1.5 0 0 1 5 10.5M20.5 20V4c-1.5 1-2 3-2 5.5V12h2" />
      </symbol>
      <symbol id="icon-furniture" viewBox="0 0 24 24">
        <path d="M7 3.5h10l-1 8H8zM6 11.5h12v3H6zM7 14.5l-1 6M17 14.5l1 6M8.5 14.5l-.5 3h8l-.5-3" />
      </symbol>
      <symbol id="icon-backdrop" viewBox="0 0 24 24">
        <path d="M4.5 20.5V11a7.5 7.5 0 0 1 15 0v9.5M8 20.5V11a4 4 0 0 1 8 0v9.5M3 20.5h18M6.5 6.5l1.2 1.2M17.5 6.5l-1.2 1.2M12 3.5v1.7" />
      </symbol>
      <symbol id="icon-signage" viewBox="0 0 24 24">
        <path d="M4 4.5h16v10H4zM9 14.5 7 20.5M15 14.5l2 6M8 8h8M8 11h5" />
      </symbol>
      <symbol id="icon-switch" viewBox="0 0 24 24">
        <path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4" />
      </symbol>
      <symbol id="icon-check" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.5" />
        <path d="m8 12.3 2.8 2.8 5.3-5.9" />
      </symbol>
      <symbol id="icon-close" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.5" />
        <path d="m9 9 6 6M15 9l-6 6" />
      </symbol>
      <symbol id="icon-plus" viewBox="0 0 24 24">
        <path d="M12 5v14M5 12h14" />
      </symbol>
      <symbol id="icon-undo" viewBox="0 0 24 24">
        <path d="M8.5 5 4.5 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11h-4" />
      </symbol>
      <symbol id="icon-redo" viewBox="0 0 24 24">
        <path d="m15.5 5 4 4-4 4M19.5 9H10a5.5 5.5 0 0 0 0 11h4" />
      </symbol>
      <symbol id="icon-filter" viewBox="0 0 24 24">
        <path d="M4 5.5h16l-6.2 7.3v5.7l-3.6-2v-3.7z" />
      </symbol>
      <symbol id="icon-list" viewBox="0 0 24 24">
        <path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.1M4.5 12h.1M4.5 17.5h.1" />
      </symbol>
      <symbol id="icon-plan" viewBox="0 0 24 24">
        <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
        <circle cx="8.8" cy="9.8" r="2" />
        <circle cx="15.2" cy="14.2" r="2" />
      </symbol>
      <symbol id="icon-child" viewBox="0 0 24 24">
        <circle cx="12" cy="13" r="7.5" />
        <path d="M12 5.5c0-1.6 1-2.5 2.5-2.5M9.3 12h.1M14.6 12h.1M9.5 15.5c1.4 1.4 3.6 1.4 5 0" />
      </symbol>
      <symbol id="icon-family" viewBox="0 0 24 24">
        <path d="M3.5 11.5 12 4.5l8.5 7M6 9.7v9.8h12V9.7M12 16.8c-1.8-1.3-2.8-2.1-2.8-3.3a1.4 1.4 0 0 1 2.8-.4 1.4 1.4 0 0 1 2.8.4c0 1.2-1 2-2.8 3.3z" />
      </symbol>
      <symbol id="icon-heart" viewBox="0 0 24 24">
        <path d="M12 19.5C7 16 4 13.2 4 9.6A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 8 1.6c0 3.6-3 6.4-8 9.9z" />
      </symbol>
      <symbol id="icon-mail" viewBox="0 0 24 24">
        <rect x="3.5" y="6" width="17" height="12.5" rx="1.5" />
        <path d="m3.8 6.8 8.2 6.4 8.2-6.4" />
      </symbol>
      <symbol id="icon-phone" viewBox="0 0 24 24">
        <path d="M6 3.5h3L10.5 8l-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4 5.7a2 2 0 0 1 2-2.2z" />
      </symbol>
      <symbol id="icon-web" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5s1.2-6.1 3.8-8.5z" />
      </symbol>
      <symbol id="icon-wallet" viewBox="0 0 24 24">
        <path d="M17 7.5V5H6a2 2 0 0 0-2 2v11a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18V9a1.5 1.5 0 0 0-1.5-1.5H4.1M20 11.5h-4.5a2 2 0 0 0 0 4H20" />
      </symbol>
      <symbol id="icon-chart" viewBox="0 0 24 24">
        <path d="M11 4.5a8 8 0 1 0 8.5 8.5H11zM14.5 3.5a7 7 0 0 1 6 6h-6z" />
      </symbol>
      <symbol id="icon-calculator" viewBox="0 0 24 24">
        <rect x="5.5" y="3.5" width="13" height="17" rx="1.5" />
        <path d="M8.5 7h7v3h-7zM8.7 13.5h.1M12 13.5h.1M15.3 13.5h.1M8.7 17h.1M12 17h.1M15.3 17h.1" />
      </symbol>
      <symbol id="icon-balance" viewBox="0 0 24 24">
        <path d="M12 4v16M8 20h8M5 7h14M5 7l-2.5 6.5a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6.5a2.5 2.5 0 0 0 5 0z" />
      </symbol>
      <symbol id="icon-video" viewBox="0 0 24 24">
        <rect x="3.5" y="6.5" width="12" height="11" rx="2" />
        <path d="m15.5 10.5 5-3v9l-5-3" />
      </symbol>
      <symbol id="icon-box" viewBox="0 0 24 24">
        <path d="m4 8 8-4.5L20 8v8.5l-8 4-8-4zM4 8l8 4 8-4M12 12v8.5" />
      </symbol>
      <symbol id="icon-sparkle" viewBox="0 0 24 24">
        <path d="M11 5c.7 4.4 2.6 6.3 7 7-4.4.7-6.3 2.6-7 7-.7-4.4-2.6-6.3-7-7 4.4-.7 6.3-2.6 7-7zM18.5 3.5v4M16.5 5.5h4" />
      </symbol>
      <symbol id="icon-menu" viewBox="0 0 24 24">
        <path d="M4 7h16M4 12h16M4 17h16" />
      </symbol>
    </svg>
  );
}

export function NavIcon({ name }: { name: string }) {
  return (
    <svg className="nav-icon" aria-hidden="true">
      <use href={`#icon-${name}`} />
    </svg>
  );
}

/** Sidebar icon of each budget category, so the same drawing marks it everywhere. */
export const CATEGORY_ICON: Record<string, string> = {
  Venue: "venues",
  Attire: "attire",
  Decor: "decor",
  Entertainment: "entertainment",
  "Photo + video": "photo",
  Other: "other",
};

/** Icon of each other-expense category. */
export const OTHER_EXPENSE_ICON: Record<string, string> = {
  rings: "rings",
  invitations: "invitations",
  beauty: "beauty",
  transport: "transport",
  favors: "favors",
  documents: "documents",
  other: "other",
};

/** Icon of each attire category. */
export const ATTIRE_ICON: Record<string, string> = {
  dress: "dress",
  suit: "suit",
  shirt: "shirt",
  shoes: "shoes",
  accessories: "accessories",
  jewelry: "jewelry",
  alterations: "alterations",
  other: "attire",
};

/** Icon of each decor category. */
export const DECOR_ICON: Record<string, string> = {
  flowers: "flowers",
  lighting: "lighting",
  candles: "candles",
  textiles: "textiles",
  tableware: "tableware",
  furniture: "furniture",
  backdrop: "backdrop",
  signage: "signage",
  other: "decor",
};

/** Icon of each kind of entertainment and of photo + video service, which share the "type" field. */
export const SERVICE_ICON: Record<string, string> = {
  music: "entertainment",
  objects: "box",
  photography: "photo",
  videography: "video",
  photo_video: "photo",
  other: "sparkle",
};

/** Icon of each kind of guest. */
export const GUEST_ICON: Record<string, string> = {
  family: "family",
  friend: "heart",
  godparent: "candles",
  bride: "dress",
  groom: "suit",
};

/** A small category icon inside a badge. */
export function BadgeIcon({ name }: { name: string }) {
  return (
    <svg className="place-glyph" aria-hidden="true">
      <use href={`#icon-${name}`} />
    </svg>
  );
}
