export type Choice = readonly [value: string, label: string];

export interface FieldConfig {
  name: string;
  label: string;
  kind?: "text" | "select" | "textarea" | "checkbox" | "number" | "amount" | "tel" | "email" | "url" | "date" | "time";
  choices?: readonly Choice[] | undefined;
  required?: boolean;
  /** The most letters a text can have. */
  maxLength?: number;
  /** Required only while another field holds this value, with a hint of its own for then. */
  requiredWhen?: { field: string; value: string; hint: string } | undefined;
  wide?: boolean;
  integer?: boolean;
  /** Smallest and largest number allowed (numbers start at 0 otherwise). */
  min?: number;
  max?: number;
  default?: string | number | boolean;
  /** Only shown when adding a record. */
  createOnly?: boolean;
  /** Shown under the field. */
  hint?: string | undefined;
  /** An amount in the record's currency, which the label then names: "Price (EUR)". */
  money?: boolean;
  /** A menu's icon next to the label. */
  menuIcon?: "standard" | "vegetarian";
}

export type ResourceKey =
  | "guests"
  | "tables"
  | "venues"
  | "attires"
  | "decorations"
  | "entertainments"
  | "photo-videos"
  | "other-expenses"
  | "tasks"
  | "day-moments";

/** Whole sentences per resource: Romanian grammar can't be assembled from a noun. */
export interface ResourcePhrases {
  add: string;
  edit: string;
  added: string;
  updated: string;
  deleted: string;
  empty: string;
  emptyHint: string;
  allFilter?: string;
  details: string;
}

export interface ResourceConfig {
  key: ResourceKey;
  title: string;
  phrases: ResourcePhrases;
  endpoint: string;
  eyebrow: string;
  description: string;
  icon: string;
  navLabel: string;
  filter?: string;
  filterLabel?: string | undefined;
  filterOptions?: readonly Choice[] | undefined;
  columns: ReadonlyArray<readonly [field: string, label: string]>;
  fields: FieldConfig[];
}
