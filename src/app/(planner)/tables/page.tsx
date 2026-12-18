import { permanentRedirect } from "next/navigation";

/** Tables are added and edited on the seating page now; old links and bookmarks land there. */
export default function TablesPage() {
  permanentRedirect("/seating");
}
