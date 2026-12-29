import type { ColumnType, Generated } from "kysely";

import type { Currency } from "@/shared/domain/currency";
import type {
  AttireCategory,
  AttireType,
  DecorationType,
  DrinksPriceMode,
  EntertainmentType,
  OtherExpenseCategory,
  PaidTable,
  PhotoVideoType,
  VenueType,
} from "@/shared/domain/enums";

import type { Millis, PaidItemColumns } from "./columns";

export interface VenuesTable extends PaidItemColumns {
  id: Generated<number>;
  name: string;
  venue_type: ColumnType<VenueType, VenueType | undefined, VenueType>;
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  /** Map link (http or https), shown to guests when this venue hosts the event. */
  map_url: ColumnType<string | null, string | null | undefined, string | null>;
  capacity: number | null;
  price_menu_standard: number | null;
  /** The standard menu rate when empty. */
  price_menu_vegetarian: number | null;
  /** Children's menu; the standard menu rate when empty. */
  price_menu_child: ColumnType<number | null, number | null | undefined, number | null>;
  /** A child's vegetarian menu; the vegetarian menu rate when empty. */
  price_menu_child_vegetarian: ColumnType<number | null, number | null | undefined, number | null>;
  /** One price for every vendor team menu; empty: they cost the standard or vegetarian menu. */
  price_menu_vendor: ColumnType<number | null, number | null | undefined, number | null>;
  price_drinks: number | null;
  drinks_price_mode: DrinksPriceMode;
  /** The final drinks bill, all guests together, when `price_drinks` was an estimate; empty until it is known. */
  price_drinks_total: ColumnType<number | null, number | null | undefined, number | null>;
  /** Fees of a church or City Hall: a JSON list of { name, amount }; null when none. */
  fees: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface AttiresTable extends PaidItemColumns {
  id: Generated<number>;
  attire_type: AttireType;
  /** Dress, suit, shoes…; "other" for anything else. */
  attire_category: ColumnType<AttireCategory, AttireCategory | undefined, AttireCategory>;
  description: string | null;
  price: number | null;
}

export interface DecorationsTable extends PaidItemColumns {
  id: Generated<number>;
  name: string;
  description: string | null;
  price: number | null;
  quantity: number | null;
  decoration_type: DecorationType;
}

export interface EntertainmentsTable extends PaidItemColumns {
  id: Generated<number>;
  type: EntertainmentType;
  description: string | null;
  price: number | null;
  /** Menus the restaurant serves this vendor's team. */
  team_menus_standard: ColumnType<number | null, number | null | undefined, number | null>;
  team_menus_vegetarian: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface PhotoVideosTable extends PaidItemColumns {
  id: Generated<number>;
  type: PhotoVideoType;
  description: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  price: number | null;
  /** Menus the restaurant serves this vendor's team. */
  team_menus_standard: ColumnType<number | null, number | null | undefined, number | null>;
  team_menus_vegetarian: ColumnType<number | null, number | null | undefined, number | null>;
}

/** Costs that fit none of the vendor categories. */
export interface OtherExpensesTable extends PaidItemColumns {
  id: Generated<number>;
  name: string;
  /** Rings, invitations, transport…; "other" for anything else. */
  category: ColumnType<OtherExpenseCategory, OtherExpenseCategory | undefined, OtherExpenseCategory>;
  description: string | null;
  /** A page about it, such as the shop's. */
  link: ColumnType<string | null, string | null | undefined, string | null>;
  price: number | null;
}

/** Money paid for one venue, vendor or item. */
export interface PaymentsTable {
  id: Generated<number>;
  /** What was paid for: a row of this table… */
  item_table: PaidTable;
  /** …with this id. */
  item_id: number;
  /** ISO date (YYYY-MM-DD). */
  paid_on: string;
  /** In `currency`, exactly as paid. */
  amount: number;
  currency: Currency;
  /** RON for 1 EUR on that day (BNR), so its value never moves; null until that rate is known. */
  rate: number | null;
  note: string | null;
}

/** A receipt, contract or photo kept with an expense or one of its payments; the file itself is in the file store. */
export interface AttachmentsTable {
  id: Generated<number>;
  item_table: PaidTable;
  item_id: number;
  /** The payment it proves; null when it belongs to the item itself. */
  payment_id: number | null;
  /** Where the file is in the store (src/server/file-store.ts). */
  storage_key: string;
  file_name: string;
  content_type: string;
  /** Bytes. */
  size: number;
  uploaded_by: number | null;
  created_at: Millis;
  /**
   * Null while it is attached. Otherwise since when it isn't: removed, or
   * not uploaded yet (then equal to created_at). The file is kept for a
   * while, so Undo can bring it back (see features/attachments/server/attachments.ts).
   */
  removed_at: Millis | null;
}

/** RON per euro as published by BNR, one row per banking day. */
export interface ExchangeRatesTable {
  id: Generated<number>;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  rate: number;
}
