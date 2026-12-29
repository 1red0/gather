/** Records as the API answers them, whole, for tests of what the screens and PDFs make of them. */
import { BLANK } from "@/features/demo/model/demo-wedding";
import type {
  Attire,
  Decoration,
  Entertainment,
  OtherExpense,
  PaidInRon,
  PhotoVideo,
  PlannerData,
  Priced,
  SeatingTable,
  ShownGuest,
  Task,
  VenueChoice,
} from "@/shared/domain/records";

/** A row of a list, with the fields that matter to the test; the rest are as a new one has them. */
const of =
  <R extends { id: number }>(table: keyof typeof BLANK) =>
  (fields: Partial<R> & Partial<PaidInRon> = {}): R =>
    ({ id: 1, ...structuredClone(BLANK[table]), ...fields }) as unknown as R;

export const aGuest = of<ShownGuest>("guests");
/** Numbered like its id, unless the test says otherwise. */
export const aTable = (fields: Partial<SeatingTable> = {}) =>
  of<SeatingTable>("tables")({ table_number: fields.id ?? 1, ...fields });
export const aVenue = of<VenueChoice>("venues");
export const anAttire = of<Priced<Attire>>("attires");
export const aDecoration = of<Priced<Decoration>>("decorations");
export const anEntertainment = of<Priced<Entertainment>>("entertainments");
export const aPhotoVideo = of<Priced<PhotoVideo>>("photo_videos");
export const anOtherExpense = of<Priced<OtherExpense>>("other_expenses");
export const aTask = of<Task>("tasks");

/** A planner with only these lists filled in. */
export const aPlanner = (lists: Partial<PlannerData> = {}): PlannerData => ({
  guests: [],
  tables: [],
  venues: [],
  attires: [],
  decorations: [],
  entertainments: [],
  "photo-videos": [],
  "other-expenses": [],
  tasks: [],
  ...lists,
});
