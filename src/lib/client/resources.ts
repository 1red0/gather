import { PAID_TABLES, type PaidTable } from "@/lib/domain/enums";
import { t } from "@/lib/i18n";

export type Choice = readonly [value: string, label: string];

export const enumChoices = {
  guest_type: [
    ["family", "Family"],
    ["friend", "Friend"],
    ["godparent", "Godparent"],
    ["bride", "Bride"],
    ["groom", "Groom"],
  ],
  guest_side: [
    ["bride", "Bride's side"],
    ["groom", "Groom's side"],
    ["both", "Both sides"],
    ["none", "No side"],
  ],
  menu_type: [
    ["standard", "Standard"],
    ["vegetarian", "Vegetarian"],
  ],
  rsvp_status: [
    ["yes", "Yes"],
    ["no", "No"],
    ["pending", "Awaiting reply"],
  ],
  drinks_price_mode: [
    ["fixed_per_person", "Fixed per person · open bar"],
    ["average_per_person", "Estimated average per person"],
  ],
  table_type: [
    ["guests", "Guests"],
    ["parents", "Parents"],
    ["wedding_party", "Wedding party"],
  ],
  attire_category: [
    ["dress", "Dress"],
    ["suit", "Suit"],
    ["shirt", "Shirt"],
    ["shoes", "Shoes"],
    ["accessories", "Accessories"],
    ["jewelry", "Jewelry"],
    ["alterations", "Alterations"],
    ["other", "Other"],
  ],
  attire_type: [
    ["bride", "Bride"],
    ["groom", "Groom"],
    ["common", "Shared"],
  ],
  decoration_type: [
    ["flowers", "Flowers"],
    ["lighting", "Lighting"],
    ["candles", "Candles"],
    ["textiles", "Linens & textiles"],
    ["tableware", "Tableware"],
    ["furniture", "Furniture"],
    ["backdrop", "Arches & backdrops"],
    ["signage", "Signs & table numbers"],
    ["other", "Other"],
  ],
  entertainment_type: [
    ["music", "Music"],
    ["objects", "Objects"],
    ["other", "Other"],
  ],
  currency: [
    ["RON", "RON · lei"],
    ["EUR", "EUR · euro"],
  ],
  venue_type: [
    ["restaurant", "Restaurant"],
    ["church", "Church"],
    ["city_hall", "City Hall"],
  ],
  other_expense_category: [
    ["rings", "Rings"],
    ["invitations", "Invitations & stationery"],
    ["beauty", "Hair & makeup"],
    ["transport", "Transport"],
    ["favors", "Guest favors"],
    ["documents", "Documents & fees"],
    ["other", "Other"],
  ],
  photo_video_type: [
    ["photography", "Photography"],
    ["videography", "Videography"],
    ["photo_video", "Photo + video package"],
    ["other", "Other"],
  ],
} satisfies Record<string, Choice[]>;

export interface FieldConfig {
  name: string;
  label: string;
  kind?: "text" | "select" | "textarea" | "checkbox" | "number" | "tel" | "email" | "url" | "date";
  choices?: readonly Choice[];
  required?: boolean;
  /** Required only while another field holds this value, with a hint of its own for then. */
  requiredWhen?: { field: string; value: string; hint: string };
  wide?: boolean;
  integer?: boolean;
  step?: string;
  /** Smallest and largest number allowed (numbers start at 0 otherwise). */
  min?: number;
  max?: number;
  default?: string | number | boolean;
  /** Only shown when adding a record. */
  createOnly?: boolean;
  /** Shown under the field. */
  hint?: string;
  /** A price in the record's currency, which the label then names: "Price (EUR)". */
  money?: boolean;
  /** A menu's icon next to the label. */
  menuIcon?: "standard" | "vegetarian";
}

/** The currency a venue, vendor or item is priced and paid in; asked before its prices. */
const currencyField: FieldConfig = {
  name: "currency",
  label: "Currency",
  kind: "select",
  choices: enumChoices.currency,
  default: "RON",
  required: true,
  hint: "The currency you owe them in. Prices are typed in it.",
};

/** Which day's rate converts it between RON and EUR (RateEditor); follows the currency. */
const rateField: FieldConfig = {
  name: "rate_on",
  label: "Exchange rate",
  hint: "Used to show the price in the other currency. Payments keep the rate of their own day.",
};

/** What has been paid to a vendor, and when the rest is due. */
const paymentFields: FieldConfig[] = [
  {
    name: "payments",
    label: "Payments",
    wide: true,
    hint: "Each payment counts at the BNR rate of its day, so what is left to pay doesn't move with the rate.",
  },
  { name: "rest_rate_on", label: "Exchange rate for what is left to pay" },
  { name: "due_date", label: "Next payment due", kind: "date" },
];

/** Menus the restaurant serves a vendor's team; priced in the budget at the restaurant's rates. */
const teamMenuFields: FieldConfig[] = [
  {
    name: "team_menus_standard",
    label: "Team menus · standard",
    kind: "number",
    integer: true,
    menuIcon: "standard",
    hint: "Meals the restaurant serves their team. Added to the restaurant's bill in the budget.",
  },
  {
    name: "team_menus_vegetarian",
    label: "Team menus · vegetarian",
    kind: "number",
    integer: true,
    menuIcon: "vegetarian",
  },
];

/** Private notes: only the couple sees them, never a guest. */
const notesField: FieldConfig = {
  name: "notes",
  label: "Private notes",
  kind: "textarea",
  wide: true,
  hint: "Only you see these.",
};

export type ResourceKey =
  | "guests"
  | "tables"
  | "venues"
  | "attires"
  | "decorations"
  | "entertainments"
  | "photo-videos"
  | "other-expenses"
  | "tasks";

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
  filterLabel?: string;
  filterOptions?: readonly Choice[];
  columns: ReadonlyArray<readonly [field: string, label: string]>;
  fields: FieldConfig[];
  partnerFields?: FieldConfig[];
}

const definitions: Record<ResourceKey, ResourceConfig> = {
  guests: {
    key: "guests",
    title: "Guests",
    navLabel: "Guests",
    icon: "guests",
    phrases: {
      add: "Add guest",
      edit: "Edit guest",
      added: "Guest added.",
      updated: "Guest updated.",
      deleted: "Guest deleted.",
      empty: "No guests yet",
      emptyHint: "Add your first guest to get things moving.",
      allFilter: "All guest types",
      details: "GUEST DETAILS",
    },
    endpoint: "/api/v1/guests",
    eyebrow: "THE PEOPLE WHO MAKE IT YOURS",
    description: "Keep your favorite people close and the details in order.",
    columns: [
      ["name", "Name"],
      ["guest_type", "Type"],
      ["guest_side", "Side"],
      ["rsvp_status", "RSVP"],
      ["menu_type", "Menu"],
      ["table_id", "Table"],
      ["ceremonies", "Ceremonies"],
    ],
    fields: [
      { name: "name", label: "Full name", required: true },
      { name: "guest_type", label: "Guest type", kind: "select", choices: enumChoices.guest_type, required: true },
      { name: "guest_side", label: "Side", kind: "select", choices: enumChoices.guest_side, required: true },
      { name: "menu_type", label: "Menu", kind: "select", choices: enumChoices.menu_type, required: true },
      { name: "phone", label: "Phone", kind: "tel" },
      { name: "table_id", label: "Table", kind: "select" },
      { name: "gift_amount", label: "Gift received (RON)", kind: "number", step: "0.01" },
      { name: "attends_church", label: "Comes to the church", kind: "checkbox", default: false },
      { name: "attends_city_hall", label: "Comes to City Hall", kind: "checkbox", default: false },
      { name: "plus_one", label: "Bringing a plus-one", kind: "checkbox", default: false, createOnly: true },
      { name: "children_count", label: "Children coming", kind: "number", integer: true, default: 0 },
      { ...notesField, hint: "Only you see these; never shown on their RSVP link." },
    ],
    partnerFields: [
      { name: "partner_name", label: "Full name", required: true },
      { name: "partner_menu_type", label: "Menu", kind: "select", choices: enumChoices.menu_type, required: true },
      { name: "partner_phone", label: "Phone", kind: "tel" },
    ],
  },
  tables: {
    key: "tables",
    title: "Tables",
    navLabel: "Tables",
    icon: "tables",
    phrases: {
      add: "Add table",
      edit: "Edit table",
      added: "Table added.",
      updated: "Table updated.",
      deleted: "Table deleted.",
      empty: "No tables yet",
      emptyHint: "Add your first table to get things moving.",
      details: "TABLE DETAILS",
    },
    endpoint: "/api/v1/tables",
    eyebrow: "A PLACE FOR EVERYONE",
    description: "Keep the seating plan comfortable and easy to scan.",
    columns: [
      ["id", "Table"],
      ["name", "Name"],
      ["table_type", "Type"],
      ["capacity", "Seats"],
      ["available_seats", "Available seats"],
    ],
    fields: [
      {
        name: "table_number",
        label: "Table number",
        kind: "number",
        integer: true,
        min: 1,
        max: 999,
        hint: "Leave empty for the next free number. Table 1 is the wedding party table.",
      },
      { name: "name", label: "Optional name" },
      {
        name: "table_type",
        label: "Table type",
        kind: "select",
        choices: enumChoices.table_type,
        default: "guests",
        required: true,
      },
      {
        name: "capacity",
        label: "Seat capacity",
        kind: "number",
        integer: true,
        min: 2,
        max: 15,
        default: 10,
        required: true,
        hint: "From 2 to 15 seats",
      },
      notesField,
    ],
  },
  venues: {
    key: "venues",
    title: "Venues",
    navLabel: "Venues",
    icon: "venues",
    phrases: {
      add: "Add venue",
      edit: "Edit venue",
      added: "Venue added.",
      updated: "Venue updated.",
      deleted: "Venue deleted.",
      empty: "No venues yet",
      emptyHint: "Add your first venue to get things moving.",
      allFilter: "All venue types",
      details: "VENUE DETAILS",
    },
    endpoint: "/api/v1/venues",
    eyebrow: "FIND YOUR PLACE",
    description: "Compare spaces, contacts, capacities, and menu costs.",
    filter: "venue_type",
    filterLabel: "Venue type",
    filterOptions: enumChoices.venue_type,
    columns: [
      ["venue_summary", "Venue"],
      ["capacity", "Capacity"],
      ["venue_pricing", "Prices"],
      ["contact_summary", "Contact"],
      ["payment_status", "Payment"],
    ],
    fields: [
      { name: "name", label: "Venue name", required: true },
      {
        name: "venue_type",
        label: "Venue type",
        kind: "select",
        choices: enumChoices.venue_type,
        default: "restaurant",
        required: true,
        hint: "The restaurant hosts the party; the church and City Hall host the ceremonies.",
      },
      { name: "address", label: "Address", wide: true },
      {
        name: "map_url",
        label: "Map link",
        kind: "url",
        wide: true,
        hint: "Share link from Google Maps or Waze. Guests open it from their RSVP link when this venue hosts the event.",
      },
      { name: "contact_email", label: "Contact email", kind: "email" },
      { name: "contact_phone", label: "Contact phone", kind: "tel" },
      { name: "contact_website", label: "Website", kind: "url", wide: true },
      { name: "capacity", label: "Guest capacity", kind: "number", integer: true },
      currencyField,
      rateField,
      { name: "price_menu_standard", label: "Standard menu price", kind: "number", step: "0.01", money: true },
      {
        name: "price_menu_vegetarian",
        label: "Vegetarian menu price",
        kind: "number",
        step: "0.01",
        money: true,
        hint: "Empty: counted at the standard menu price",
      },
      {
        name: "price_menu_child",
        label: "Children's menu price",
        kind: "number",
        step: "0.01",
        money: true,
        hint: "Empty: children are counted at the standard menu price",
      },
      {
        name: "price_menu_child_vegetarian",
        label: "Children's vegetarian menu price",
        kind: "number",
        step: "0.01",
        money: true,
        hint: "Empty: children who eat vegetarian are counted at the vegetarian menu price",
      },
      {
        name: "price_menu_vendor",
        label: "Vendor team menu price",
        kind: "number",
        step: "0.01",
        money: true,
        hint: "Many restaurants charge less for the band's or photographers' meals. Empty: counted at the standard or vegetarian menu price",
      },
      { name: "price_drinks", label: "Drinks price per person", kind: "number", step: "0.01", money: true },
      {
        name: "drinks_price_mode",
        label: "Drinks pricing",
        kind: "select",
        choices: enumChoices.drinks_price_mode,
        required: true,
      },
      {
        name: "price_drinks_total",
        label: "Final drinks price, in total",
        kind: "number",
        step: "0.01",
        money: true,
        hint: "What the drinks cost in the end, for all guests together. It replaces the estimate in the budget.",
      },
      {
        name: "fees",
        label: "Fees",
        wide: true,
        hint: "Add each fee the church or City Hall charges, if any. They are added to the budget.",
      },
      ...paymentFields,
      notesField,
    ],
  },
  attires: {
    key: "attires",
    title: "Attire",
    navLabel: "Attire",
    icon: "attire",
    phrases: {
      add: "Add attire item",
      edit: "Edit attire item",
      added: "Attire item added.",
      updated: "Attire item updated.",
      deleted: "Attire item deleted.",
      empty: "No attire yet",
      emptyHint: "Add your first attire item to get things moving.",
      allFilter: "All attire types",
      details: "ATTIRE DETAILS",
    },
    endpoint: "/api/v1/attires",
    eyebrow: "THE LOOK AND FEEL",
    description: "Track the outfits and details that bring the day together.",
    filter: "attire_type",
    filterLabel: "Attire type",
    filterOptions: enumChoices.attire_type,
    columns: [
      ["attire_category", "Category"],
      ["attire_type", "For"],
      ["description", "Details"],
      ["price", "Price"],
      ["payment_status", "Payment"],
    ],
    fields: [
      {
        name: "attire_category",
        label: "Category",
        kind: "select",
        choices: enumChoices.attire_category,
        default: "other",
        required: true,
      },
      { name: "attire_type", label: "For", kind: "select", choices: enumChoices.attire_type, required: true },
      {
        name: "description",
        label: "Details",
        wide: true,
        hint: "Optional, such as the shop, model or colour. Leave empty if the category says it all.",
      },
      currencyField,
      rateField,
      { name: "price", label: "Price", kind: "number", step: "0.01", money: true },
      ...paymentFields,
      notesField,
    ],
  },
  decorations: {
    key: "decorations",
    title: "Decor",
    navLabel: "Decor",
    icon: "decor",
    phrases: {
      add: "Add decor item",
      edit: "Edit decor item",
      added: "Decor item added.",
      updated: "Decor item updated.",
      deleted: "Decor item deleted.",
      empty: "No decor yet",
      emptyHint: "Add your first decor item to get things moving.",
      allFilter: "All decor types",
      details: "DECOR DETAILS",
    },
    endpoint: "/api/v1/decorations",
    eyebrow: "MAKE THE SPACE YOURS",
    description: "Keep flowers, lighting, and finishing touches in one place.",
    filter: "decoration_type",
    filterLabel: "Decor type",
    filterOptions: enumChoices.decoration_type,
    columns: [
      ["decoration_type", "Category"],
      ["name", "Details"],
      ["quantity", "Quantity"],
      ["price", "Unit price"],
      ["payment_status", "Payment"],
    ],
    fields: [
      {
        name: "decoration_type",
        label: "Category",
        kind: "select",
        choices: enumChoices.decoration_type,
        default: "other",
        required: true,
      },
      {
        name: "name",
        label: "Details",
        hint: "Optional, such as the model, colour or supplier. Leave empty if the category says it all.",
      },
      { name: "description", label: "Description", kind: "textarea", wide: true },
      { name: "quantity", label: "Quantity", kind: "number", integer: true },
      currencyField,
      rateField,
      { name: "price", label: "Price", kind: "number", step: "0.01", money: true },
      ...paymentFields,
      notesField,
    ],
  },
  entertainments: {
    key: "entertainments",
    title: "Entertainment",
    navLabel: "Entertainment",
    icon: "entertainment",
    phrases: {
      add: "Add entertainment",
      edit: "Edit entertainment",
      added: "Entertainment added.",
      updated: "Entertainment updated.",
      deleted: "Entertainment deleted.",
      empty: "No entertainment yet",
      emptyHint: "Add your first entertainment item to get things moving.",
      allFilter: "All entertainment types",
      details: "ENTERTAINMENT DETAILS",
    },
    endpoint: "/api/v1/entertainments",
    eyebrow: "GIVE THE DAY ITS RHYTHM",
    description: "Organize music and all the little moments in between.",
    filter: "type",
    filterLabel: "Entertainment type",
    filterOptions: enumChoices.entertainment_type,
    columns: [
      ["type", "Category"],
      ["description", "Description"],
      ["price", "Price"],
      ["team_menus", "Team menus"],
      ["payment_status", "Payment"],
    ],
    fields: [
      { name: "type", label: "Category", kind: "select", choices: enumChoices.entertainment_type, required: true },
      { name: "description", label: "Description", kind: "textarea", wide: true },
      ...teamMenuFields,
      currencyField,
      rateField,
      { name: "price", label: "Price", kind: "number", step: "0.01", money: true },
      ...paymentFields,
      notesField,
    ],
  },
  "photo-videos": {
    key: "photo-videos",
    title: "Photo + video",
    navLabel: "Photo + video",
    icon: "photo",
    phrases: {
      add: "Add photo/video service",
      edit: "Edit photo/video service",
      added: "Photo/video service added.",
      updated: "Photo/video service updated.",
      deleted: "Photo/video service deleted.",
      empty: "No photo + video services yet",
      emptyHint: "Add your first photo/video service to get things moving.",
      allFilter: "All service types",
      details: "PHOTO + VIDEO DETAILS",
    },
    endpoint: "/api/v1/photo-videos",
    eyebrow: "SAVE THE GOOD PARTS",
    description: "Keep creative teams, contact details, and pricing together.",
    filter: "type",
    filterLabel: "Service type",
    filterOptions: enumChoices.photo_video_type,
    columns: [
      ["type", "Service"],
      ["description", "Description"],
      ["contact_email", "Email"],
      ["price", "Price"],
      ["team_menus", "Team menus"],
      ["payment_status", "Payment"],
    ],
    fields: [
      { name: "type", label: "Service type", kind: "select", choices: enumChoices.photo_video_type, required: true },
      { name: "description", label: "Description", kind: "textarea", wide: true },
      { name: "contact_email", label: "Contact email", kind: "email" },
      { name: "contact_phone", label: "Contact phone", kind: "tel" },
      { name: "contact_website", label: "Website", kind: "url", wide: true },
      ...teamMenuFields,
      currencyField,
      rateField,
      { name: "price", label: "Price", kind: "number", step: "0.01", money: true },
      ...paymentFields,
      notesField,
    ],
  },
  "other-expenses": {
    key: "other-expenses",
    title: "Other expenses",
    navLabel: "Other expenses",
    icon: "other",
    phrases: {
      add: "Add expense",
      edit: "Edit expense",
      added: "Expense added.",
      updated: "Expense updated.",
      deleted: "Expense deleted.",
      empty: "No other expenses yet",
      emptyHint: "Add anything that is not a venue, attire, decor, entertainment or photo + video cost.",
      allFilter: "All categories",
      details: "EXPENSE DETAILS",
    },
    endpoint: "/api/v1/other-expenses",
    eyebrow: "EVERYTHING ELSE",
    description: "Costs that fit no other category, such as rings, invitations, transport or the hairdresser.",
    filter: "category",
    filterLabel: "Category",
    filterOptions: enumChoices.other_expense_category,
    columns: [
      ["category", "Category"],
      ["name", "Details"],
      ["description", "Description"],
      ["price", "Price"],
      ["payment_status", "Payment"],
    ],
    fields: [
      {
        name: "category",
        label: "Category",
        kind: "select",
        choices: enumChoices.other_expense_category,
        default: "other",
        required: true,
      },
      {
        name: "name",
        label: "Details",
        hint: "Optional, such as the shop or what exactly. Leave empty if the category says it all.",
        requiredWhen: { field: "category", value: "other", hint: "What the expense is for." },
      },
      currencyField,
      rateField,
      { name: "price", label: "Price", kind: "number", step: "0.01", money: true },
      { name: "description", label: "Description", kind: "textarea", wide: true },
      {
        name: "link",
        label: "Link",
        kind: "url",
        wide: true,
        hint: "Such as the shop's page. It opens from the list.",
      },
      ...paymentFields,
      notesField,
    ],
  },
  tasks: {
    key: "tasks",
    title: "To-do",
    navLabel: "To-do",
    icon: "tasks",
    phrases: {
      add: "Add task",
      edit: "Edit task",
      added: "Task added.",
      updated: "Task updated.",
      deleted: "Task deleted.",
      empty: "No tasks yet",
      emptyHint: "Add your first task to get things moving.",
      details: "TASK DETAILS",
    },
    endpoint: "/api/v1/tasks",
    eyebrow: "ONE THING AT A TIME",
    description: "Everything still to book, send or decide, with its deadline.",
    columns: [
      ["done", "Done"],
      ["title", "Task"],
      ["due_date", "Due"],
      ["notes", "Notes"],
    ],
    fields: [
      { name: "title", label: "Task", required: true, wide: true },
      { name: "due_date", label: "Due date", kind: "date" },
      { name: "done", label: "Done", kind: "checkbox", default: false },
      { name: "notes", label: "Notes", kind: "textarea", wide: true },
    ],
  },
};

export const resourceKeys = Object.keys(definitions) as ResourceKey[];

const translateChoices = (list: readonly Choice[]): Choice[] =>
  list.map(([value, label]) => [value, t(label)] as const);

const translateField = (field: FieldConfig): FieldConfig => ({
  ...field,
  label: t(field.label),
  hint: field.hint && t(field.hint),
  requiredWhen: field.requiredWhen && { ...field.requiredWhen, hint: t(field.requiredWhen.hint) },
  choices: field.choices && translateChoices(field.choices),
});

/** A resource's screen configuration, in the current language. */
/** The database table of a screen whose records cost money (and can have receipts); null for the others. */
export const paidTableOf = (key: ResourceKey): PaidTable | null =>
  PAID_TABLES.find((table) => table === key.replaceAll("-", "_")) ?? null;

export function resource(key: ResourceKey): ResourceConfig {
  const config = definitions[key];
  return {
    ...config,
    title: t(config.title),
    navLabel: t(config.navLabel),
    eyebrow: t(config.eyebrow),
    description: t(config.description),
    filterLabel: config.filterLabel && t(config.filterLabel),
    filterOptions: config.filterOptions && translateChoices(config.filterOptions),
    columns: config.columns.map(([field, label]) => [field, t(label)] as const),
    fields: config.fields.map(translateField),
    partnerFields: config.partnerFields?.map(translateField),
    phrases: Object.fromEntries(
      Object.entries(config.phrases).map(([name, text]) => [name, t(text)]),
    ) as unknown as ResourcePhrases,
  };
}

/** The values of a fixed list with their labels, in the current language. */
export function choices(name: keyof typeof enumChoices): Choice[] {
  return translateChoices(enumChoices[name]);
}

/** The label of one value of a fixed list ("photo_video" → "Photo + video package"). */
export function choiceLabel(name: keyof typeof enumChoices, value: unknown): string {
  const label = (enumChoices[name] as readonly Choice[]).find(([option]) => option === value)?.[1];
  return label ? t(label) : String(value ?? "");
}

/** Resources that are vendors or items with a price, i.e. something to pay. */
export const VENDOR_KEYS = [
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo-videos",
] as const satisfies readonly ResourceKey[];

/** Seats a table gets when its type is picked. */
export const DEFAULT_TABLE_CAPACITY: Record<string, number> = { guests: 10, parents: 4, wedding_party: 4 };

/** The guest linked to this one, in either direction. */
export function findPartner(guest: ApiRecordLike, guests: ApiRecordLike[]): ApiRecordLike | undefined {
  if (guest.partner_id != null) return guests.find((other) => other.id === guest.partner_id);
  return guests.find((other) => other.partner_id === guest.id);
}

/** "Comes with X" on both guests of a pair, or for the couple "Partner of X". */
export function partnerLabel(guest: ApiRecordLike, guests: ApiRecordLike[]): string | null {
  const partner = findPartner(guest, guests);
  if (!partner) return null;
  const name = String(partner.name);
  return isCouple(guest.guest_type) ? t("Partner of {name}", { name }) : t("Comes with {name}", { name });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiRecordLike = Record<string, any> & { id: number };

export function isCouple(type: unknown): boolean {
  return type === "bride" || type === "groom";
}

export function isSpecialGuest(type: unknown): boolean {
  return type === "bride" || type === "groom" || type === "godparent";
}

const WEDDING_PARTY = ["bride", "groom", "godparent"];

/** The bride, the groom and the godparents first, then everyone else in the order they were. */
export function weddingPartyFirst<T extends ApiRecordLike>(guests: readonly T[]): T[] {
  const rank = (guest: T) =>
    isSpecialGuest(guest.guest_type) ? WEDDING_PARTY.indexOf(guest.guest_type) : WEDDING_PARTY.length;
  return [...guests].sort((a, b) => rank(a) - rank(b));
}
