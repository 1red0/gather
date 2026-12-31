import type { Migration } from "kysely/migration";

import type { DialectName } from "../config";
import * as initialSchema from "./2026_12_17_0001_initial_schema";
import * as usersAndSessions from "./2026_12_17_0002_users_and_sessions";
import * as planningTools from "./2026_12_17_0003_planning_tools";
import * as eventDetails from "./2026_12_17_0004_event_details";
import * as eventVenue from "./2026_12_17_0005_event_venue";
import * as ceremonies from "./2026_12_17_0006_ceremonies";
import * as ceremonyPairsAndAnswers from "./2026_12_17_0007_ceremony_pairs_and_answers";
import * as godparentsAtCeremonies from "./2026_12_17_0008_godparents_at_ceremonies";
import * as venueFee from "./2026_12_17_0009_venue_fee";
import * as childrenAndRsvpPlusOnes from "./2026_12_17_0010_children_and_rsvp_plus_ones";
import * as oneGiftPerPair from "./2026_12_17_0011_one_gift_per_pair";
import * as privateNotes from "./2026_12_17_0012_private_notes";
import * as childrenMenus from "./2026_12_17_0013_children_menus";
import * as venueFeesAndOtherExpenses from "./2026_12_17_0014_venue_fees_and_other_expenses";
import * as rsvpMessage from "./2026_12_17_0015_rsvp_message";
import * as userRoles from "./2026_12_18_0001_user_roles";
import * as childVegetarianMenuPrice from "./2026_12_18_0002_child_vegetarian_menu_price";
import * as childrenMenusOnly from "./2026_12_18_0003_children_menus_only";
import * as vendorTeamMenusAndExpenseCategories from "./2026_12_18_0003_vendor_team_menus_and_expense_categories";
import * as vendorTeamMenusAgain from "./2026_12_18_0004_vendor_team_menus_and_expense_categories";
import * as attireCategories from "./2026_12_18_0005_attire_categories";
import * as oneGuestTableType from "./2026_12_19_0001_one_guest_table_type";
import * as seatWeddingParty from "./2026_12_19_0002_seat_wedding_party";
import * as decorCategories from "./2026_12_18_0006_decor_categories";
import * as roomPlan from "./2026_12_19_0003_room_plan";
import * as tableNumbers from "./2026_12_19_0004_table_numbers";
import * as guestRsvpGroupId from "./2026_12_19_0005_guest_rsvp_group_id";
import * as eventPalette from "./2026_12_23_0001_event_palette";
import * as exchangeRates from "./2026_12_23_0003_exchange_rates";
import * as payments from "./2026_12_23_0002_payments";
import * as attachments from "./2026_12_23_0004_attachments";
import * as members from "./2026_12_23_0005_members";
import * as itemRateDay from "./2026_12_23_0006_item_rate_day";
import * as drinksFinalPrice from "./2026_12_24_0001_drinks_final_price";
import * as events from "./2026_12_26_0001_events";
import * as signUp from "./2026_12_26_0002_sign_up";
import * as masterAccount from "./2026_12_26_0003_master_account";
import * as googleAndEmails from "./2026_12_27_0001_google_and_emails";
import * as invites from "./2026_12_27_invites";
import * as storageLimits from "./2026_12_27_storage_limits";
import * as weddingLimit from "./2026_12_27_wedding_limit";
import * as appTexts from "./2026_12_28_app_texts";
import * as forgetDeletedGuests from "./2026_12_28_forget_deleted_guests";
import * as blockedAccounts from "./2026_12_29_blocked_accounts";
import * as guestInvitation from "./2026_12_30_guest_invitation";
import * as appLook from "./2026_12_31_app_look";
import * as letteringAndMaterial from "./2026_12_31_lettering_and_material";
import * as weddingBudget from "./2026_12_31_wedding_budget";
import * as otherExpenseLink from "./2026_12_31_other_expense_link";
import * as tableLock from "./2026_12_31_table_lock";
import * as saveIds from "./2026_12_31_save_ids";
import * as usedInvites from "./2027_01_01_used_invites";
import * as budgetAccess from "./2027_01_02_budget_access";
import * as inviteNames from "./2027_01_03_invite_names";
import * as bookingStatus from "./2027_01_04_booking_status";
import * as dateChanged from "./2027_01_04_date_changed";
import * as rsvpByLink from "./2027_01_04_rsvp_by_link";
import * as plannedPayments from "./2027_01_05_planned_payments";
import * as guestDiet from "./2027_01_06_guest_diet";
import * as firstSteps from "./2027_01_05_first_steps";
import * as taskAssignee from "./2027_01_06_task_assignee";
import * as dayPlan from "./2027_01_07_day_plan";
import * as vendorContacts from "./2027_01_06_vendor_contacts";
import * as giftsInEuros from "./2027_01_07_gifts_in_euros";
import * as questionsPhone from "./2027_01_08_questions_phone";
import * as cancelledWeddings from "./2027_01_10_cancelled_weddings";
import * as weddingOffers from "./2027_01_07_wedding_offers";
import * as calendarLinks from "./2027_01_09_calendar_links";
import * as rsvpSent from "./2027_01_11_rsvp_sent";
import { ddlOf, type Ddl, type MigrationStep } from "./ddl";

/**
 * Every change of the database's tables, by the name it is recorded under.
 *
 * They are listed here, not found in the folder, so they are bundled with the
 * app on Vercel. Add a new one in a file of its own, with a name that sorts
 * last. Never edit or rename one that has already run on a real database.
 */
const STEPS: Record<string, MigrationStep> = {
  "2026_12_17_0001_initial_schema": initialSchema,
  "2026_12_17_0002_users_and_sessions": usersAndSessions,
  "2026_12_17_0003_planning_tools": planningTools,
  "2026_12_17_0004_event_details": eventDetails,
  "2026_12_17_0005_event_venue": eventVenue,
  "2026_12_17_0006_ceremonies": ceremonies,
  "2026_12_17_0007_ceremony_pairs_and_answers": ceremonyPairsAndAnswers,
  "2026_12_17_0008_godparents_at_ceremonies": godparentsAtCeremonies,
  "2026_12_17_0009_venue_fee": venueFee,
  "2026_12_17_0010_children_and_rsvp_plus_ones": childrenAndRsvpPlusOnes,
  "2026_12_17_0011_one_gift_per_pair": oneGiftPerPair,
  "2026_12_17_0012_private_notes": privateNotes,
  "2026_12_17_0013_children_menus": childrenMenus,
  "2026_12_17_0014_venue_fees_and_other_expenses": venueFeesAndOtherExpenses,
  "2026_12_17_0015_rsvp_message": rsvpMessage,
  "2026_12_18_0001_user_roles": userRoles,
  "2026_12_18_0002_child_vegetarian_menu_price": childVegetarianMenuPrice,
  "2026_12_18_0003_children_menus_only": childrenMenusOnly,
  "2026_12_18_0003_vendor_team_menus_and_expense_categories": vendorTeamMenusAndExpenseCategories,
  "2026_12_18_0004_vendor_team_menus_and_expense_categories": vendorTeamMenusAgain,
  "2026_12_18_0005_attire_categories": attireCategories,
  "2026_12_19_0001_one_guest_table_type": oneGuestTableType,
  "2026_12_19_0002_seat_wedding_party": seatWeddingParty,
  "2026_12_18_0006_decor_categories": decorCategories,
  "2026_12_19_0003_room_plan": roomPlan,
  "2026_12_19_0004_table_numbers": tableNumbers,
  "2026_12_19_0005_guest_rsvp_group_id": guestRsvpGroupId,
  "2026_12_23_0001_event_palette": eventPalette,
  "2026_12_23_0003_exchange_rates": exchangeRates,
  "2026_12_23_0002_payments": payments,
  "2026_12_23_0004_attachments": attachments,
  "2026_12_23_0005_members": members,
  "2026_12_23_0006_item_rate_day": itemRateDay,
  "2026_12_24_0001_drinks_final_price": drinksFinalPrice,
  "2026_12_26_0001_events": events,
  "2026_12_26_0002_sign_up": signUp,
  "2026_12_26_0003_master_account": masterAccount,
  "2026_12_27_0001_google_and_emails": googleAndEmails,
  "2026_12_27_invites": invites,
  "2026_12_27_storage_limits": storageLimits,
  "2026_12_27_wedding_limit": weddingLimit,
  "2026_12_28_app_texts": appTexts,
  "2026_12_28_forget_deleted_guests": forgetDeletedGuests,
  "2026_12_29_blocked_accounts": blockedAccounts,
  "2026_12_30_guest_invitation": guestInvitation,
  "2026_12_31_app_look": appLook,
  "2026_12_31_lettering_and_material": letteringAndMaterial,
  "2026_12_31_wedding_budget": weddingBudget,
  "2026_12_31_other_expense_link": otherExpenseLink,
  "2026_12_31_table_lock": tableLock,
  "2026_12_31_save_ids": saveIds,
  "2027_01_01_used_invites": usedInvites,
  "2027_01_02_budget_access": budgetAccess,
  "2027_01_03_invite_names": inviteNames,
  "2027_01_04_booking_status": bookingStatus,
  "2027_01_04_date_changed": dateChanged,
  "2027_01_04_rsvp_by_link": rsvpByLink,
  "2027_01_05_planned_payments": plannedPayments,
  "2027_01_06_guest_diet": guestDiet,
  "2027_01_05_first_steps": firstSteps,
  "2027_01_06_task_assignee": taskAssignee,
  "2027_01_07_day_plan": dayPlan,
  "2027_01_06_vendor_contacts": vendorContacts,
  "2027_01_07_gifts_in_euros": giftsInEuros,
  "2027_01_08_questions_phone": questionsPhone,
  "2027_01_10_cancelled_weddings": cancelledWeddings,
  "2027_01_07_wedding_offers": weddingOffers,
  "2027_01_09_calendar_links": calendarLinks,
  "2027_01_11_rsvp_sent": rsvpSent,
};

const migration = ({ up, down }: MigrationStep, ddl: Ddl): Migration => ({
  up: (db) => up(db, ddl),
  down: async (db) => down?.(db, ddl),
});

/** The migrations as Kysely runs them, written once for both SQLite and PostgreSQL. */
export function buildMigrations(dialect: DialectName): Record<string, Migration> {
  const ddl = ddlOf(dialect);
  return Object.fromEntries(Object.entries(STEPS).map(([name, step]) => [name, migration(step, ddl)]));
}
