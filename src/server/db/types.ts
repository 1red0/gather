import type {
  AppSettingsTable,
  AppTextsTable,
  SessionsTable,
  ThrottleEventsTable,
  UserIdentitiesTable,
  UsersTable,
} from "./tables/accounts";
import type {
  AttachmentsTable,
  AttiresTable,
  DecorationsTable,
  EntertainmentsTable,
  ExchangeRatesTable,
  OtherExpensesTable,
  PaymentsTable,
  PhotoVideosTable,
  VenuesTable,
} from "./tables/expenses";
import type { GuestsTable } from "./tables/guests";
import type { RoomFeaturesTable, RoomPlanTable, TablesTable } from "./tables/seating";
import type {
  AuditLogTable,
  DayMomentsTable,
  EventDetailsTable,
  CalendarLinksTable,
  EventInvitesTable,
  EventMembersTable,
  EventsTable,
  TasksTable,
} from "./tables/weddings";

export interface Database {
  guests: GuestsTable;
  tables: TablesTable;
  venues: VenuesTable;
  attires: AttiresTable;
  decorations: DecorationsTable;
  entertainments: EntertainmentsTable;
  photo_videos: PhotoVideosTable;
  other_expenses: OtherExpensesTable;
  payments: PaymentsTable;
  attachments: AttachmentsTable;
  users: UsersTable;
  user_identities: UserIdentitiesTable;
  sessions: SessionsTable;
  events: EventsTable;
  event_members: EventMembersTable;
  event_invites: EventInvitesTable;
  calendar_links: CalendarLinksTable;
  tasks: TasksTable;
  day_moments: DayMomentsTable;
  event_details: EventDetailsTable;
  audit_log: AuditLogTable;
  throttle_events: ThrottleEventsTable;
  room_plan: RoomPlanTable;
  room_features: RoomFeaturesTable;
  exchange_rates: ExchangeRatesTable;
  app_settings: AppSettingsTable;
  app_texts: AppTextsTable;
}
