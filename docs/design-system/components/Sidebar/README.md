# Sidebar

The 252px `sidebar` column (forest in light) on desktop: the brand (a lime disc with a serif "G" and the "gather." wordmark with a gold dot; the look may draw another mark in the disc's place, see Looks), the open wedding (`.wedding-link`: its name between the rings and a small up-down mark, in a thin outline; it leads to the Weddings page, where it turns into the lime pill), grouped links with 11px uppercase group titles, the theme choice (icons) and RO/EN switch side by side with the RON/EUR switch under them, and the signed-in user at the bottom. The last group, "Cont", holds Members (admins only) and Settings. On screens up to 1150px tall the spacing tightens and the links shrink with the height, from 40px to 26px, so the whole menu fits from 800px up. In a lower window only the links scroll, fading out at the edge that hides more of them: the switches and the signed-in user (in the demo, the way out) always stay in sight at the bottom. Only a window a few lines high scrolls the menu as a whole. The current page is a lime pill with forest text. Icons are 18px line drawings at 1.7 stroke. The open page's title repeats its link's icon.

- The master account has a second outlined link right under the wedding's, "Toate conturile" (`.accounts-link`, icon `accounts`): both are about the whole app, the groups below only about the open wedding. On short screens the other links give it their height (24px at 800px tall).
- Under the name at the bottom, a small line says "Principal" for the master account or "Doar vizualizare" for a view-only one, which may take two lines. Above every page such an account reads one quiet line on `soft-strong`: "Poți vedea planul, dar nu îl poți schimba. Dacă vrei să editezi, vorbește cu …".
- Someone in no wedding sees only the wedding link ("Nunți") and Settings, and no tab bar.
- For someone in several weddings, the phone bar shows the open one's name in 12px under the page title.
- At 1180px and below it becomes a slide-in menu behind a 58px `sidebar` bar; at 860px and below a frosted bottom tab bar carries the four most used pages (Panou, Invitați, De făcut, Buget) and "Mai mult", which opens the menu; the active icon stands in a lime pill. The top bar then has no menu button of its own.

- The look (see Looks) may add a vine along its right edge and a heart on the current link, or faint leaves on its ground.

Source: `src/features/planner/ui/` (`PlannerShell.tsx`, `Sidebar.tsx`, `MobileBar.tsx`, `TabBar.tsx`) and `src/features/planner/model/navigation.ts` (the links).
