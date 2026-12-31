/**
 * Everything the app refuses, with a code for each: the server answers with the
 * code, and the screens show its text in the reader's language. The texts are
 * the API's, in English; what is between braces is filled in with the values.
 */
export const REFUSALS = {
  // Signing in and accounts
  signInFirst: "Authentication required",
  wrongSignIn: "Incorrect username or password",
  wrongPassword: "Current password is incorrect",
  tooManyTries: "Too many failed attempts. Try again in {minutes} minutes.",
  tooManyTriesOneMinute: "Too many failed attempts. Try again in 1 minute.",
  tooManyTriesFromNetwork: "Too many attempts from your network. Please wait a few minutes and try again.",
  accountBlocked: "This account is blocked. Ask whoever runs the app.",
  accountBlockedWrite: "This account is blocked. Write to {email}.",
  temporaryPasswordExpired: "This temporary password has expired. Ask for a new one.",
  chooseOwnPassword: "Choose your own password first",
  passwordTooShort: "Password must be at least 10 characters",
  passwordTooLong: "Password must be at most 256 characters",
  samePassword: "The new password must be different from the current one",
  usernameNotValid: "Username must be 3-64 characters: letters, digits, dot, dash or underscore",
  usernameTaken: "This username is taken. Choose another one.",
  usernameHasAccount: "This username already has an account",
  noSuchUsername: "There is no account with this username",
  emailNotValid: "Enter a valid email address",
  emailTooLong: "Email must be at most 254 characters",
  emailHasAccount: "There is already an account with this email. Sign in to that one instead.",
  emailTaken: "Another account already has this email",
  accountNotFound: "Account not found",
  masterOnlyAccounts: "Only the master account can manage all accounts",
  masterHasNoLimit: "The master account has no limit of weddings",
  masterNotBlocked: "The master account can't be blocked",
  masterNotDeleted: "The master account can't be deleted",
  ownPasswordInSettings: "Change your own password in Settings",
  ownAccountStays: "You can't remove your own account",
  weddingsChanged: "Your weddings have changed meanwhile. Close this and try again.",
  needsNewAdmin: "A wedding would have no admin left: choose who takes it over",

  // Signing in with Google
  googleOff: "Signing in with Google isn't set up on this server",
  googleExpired: "Your Google sign-in has expired. Continue with Google once more.",
  googleEmailTaken: "Another Gather account already has this Google account's email",
  googleLinkedElsewhere: "This Google account is already linked to another Gather account",
  otherGoogleLinked: "Your account already has another Google account linked. Unlink that one in Settings first.",
  emailOfGoogle: "The email is that of the linked Google account",
  passwordBeforeUnlinking: "Choose a password first, so you can still sign in",
  ownPasswordBeforeGoogle:
    "This password is a temporary one. Sign in with it, choose your own, then link Google in Settings.",
  confirmWithGoogle: "Confirm with Google that it's you first",
  confirmBeforePassword: "Confirm with Google that it's you, then choose a password",

  // Weddings, members and invitations
  noWedding: "This account isn't part of any wedding",
  noLongerMember: "You no longer have access to this wedding",
  viewOnly: "This account can only view the plan",
  weddingCancelled: "This wedding was cancelled, so its plan can't be changed any more",
  ownerOnlyCancel: "Only the wedding's owner can cancel it",
  weddingNotFound: "Wedding not found",
  weddingLimit: "Your account has reached its limit of weddings ({limit})",
  theirWeddingLimit: "They already own as many weddings as their account can have",
  adminOnlyRename: "Only an admin can rename the wedding",
  notAMember: "You aren't a member of this wedding",
  handOverFirst: "This wedding is yours: hand it over to another member before you leave it",
  onlyAdmin: "You are the only admin of this wedding, so you can't leave it",
  ownerOnlyDelete: "Only the wedding's owner can delete it",
  wrongWeddingName: "This isn't the wedding's name",
  weddingFilesStay: "The wedding's files could not be deleted from the storage. Try again.",
  adminOnlyMembers: "Only an admin can manage members",
  masterOnlyAdding: "Only the master account can do this. Invite people with a link",
  memberNotFound: "Member not found",
  alreadyMember: "They are already a member of this wedding",
  ownAccessStays: "You can't change your own access",
  ownerStaysAdmin: "The wedding's owner stays its admin",
  ownerOnlyHandOver: "Only the wedding's owner can hand it over",
  handOverToOther: "Choose someone else to hand the wedding over to",
  cannotOwn: "They can't take over the wedding: they have left it, or haven't chosen their own password yet",
  offerGone: "This wedding is no longer offered to you",
  noBudgetAccess: "This account can't see the budget and the gifts",
  noBudgetUndo: "This change is about money, which this account can't see",
  viewerSeesReceipts: "A view-only account can only see receipts",
  invitationGone: "This invitation was already used or cancelled",
  invitationNotValid: "This invitation was already used, was cancelled or has expired. Ask for a new link.",
  calendarLinkNotValid: "This calendar link doesn't work any more",
  weddingAlreadyOpen: "You can already open this wedding",
  masterOnlyContact: "Only the master account can change the contact",
  masterOnlyDefinition: "Only the master account can read the API reference",

  // Guests
  guestNotFound: "Guest not found",
  plusOneNotFound: "Plus-one guest not found",
  onlyOneOfType: "Only one {type} can be added",
  couplePairOnly: "The bride and groom can only be paired with each other",
  coupleCreatedTogether: "The bride and groom must be created as a pair",
  coupleStaysPaired: "The bride and groom must remain paired",
  coupleStaysTogether: "The bride and groom must remain paired with each other",
  coupleRolesStay: "The bride and groom roles cannot be changed after pairing",
  pairCoupleFirst: "Pair the bride and groom before assigning a couple role",
  coupleHasNoSide: "Bride and groom guests must have no side",
  noSideForCouple: "No side is reserved for bride and groom guests",
  sideRequired: "Bride and groom guests must use the no-side value; other guests require a side",
  coupleGivesNoGift: "The bride and groom don't give gifts",
  giftOnWhoInvites: "A couple's gift is recorded on the guest who brings the plus-one",
  hasPlusOne: "Guest already has a plus-one",
  isPlusOne: "Guest is already another guest's plus-one",
  alreadyPaired: "Selected guest is already paired",
  answerChangedSince: "The answer was changed in the meantime. Open the guest again and pick it.",
  notOwnPlusOne: "A guest cannot be their own plus-one",
  tooManyChildren:
    "That makes {total} children, and a guest and their plus-one can bring at most {most} together. Lower the number of children first.",
  alwaysComes: "Bride, groom, and godparent RSVP is always yes",
  guestFieldsNeeded: "Guest fields cannot be null",
  partyOneByOne: "The bride, the groom and the godparents are changed one by one",
  guestsNotFound: "Some of the selected guests do not exist",

  // RSVP links
  rsvpLinkNotValid: "This RSVP link is not valid. Please ask the couple for a new one.",
  weddingNotHappening: "The wedding is no longer taking place",
  rsvpClosed: "Your answer can no longer be changed here. If something has changed, please let the couple know.",
  rsvpTooLate: "The date to answer here has passed. Please let the couple know whether you can come.",
  rsvpAnsweredMeanwhile:
    "Someone has answered on this link since you opened it. Look at that answer before you replace it.",
  notOnInvitation: "Some of these guests are not on this invitation",
  plusOneOnlyAlone: "Only a guest who comes alone can bring a plus-one",
  noRsvpLink: "The bride, groom and godparents don't need an RSVP link",

  // Tables and the room
  tableNotFound: "Table not found",
  noSuchTable: "Selected table does not exist",
  onlyOneTable: "Only one {type} table is allowed",
  weddingPartyNumber: "The wedding party table is always table {number}",
  numberKept: "Table {number} is kept for the wedding party table",
  numberTaken: "Table {number} already exists",
  tableNumberRange: "A table number is from 1 to {most}",
  seatsRange: "A table has {least} to {most} seats",
  tableTypeNeeded: "Table type cannot be null",
  tableTooSmall: "{people} people sit at table {number}, children included, so it can't have fewer seats",
  tableFull: "Table {number} has no room: it would be {people} people on {seats} chairs",
  weddingPartySeats: "The wedding party table needs at least {seats} seats for the couple and godparents",
  weddingPartyStays: "The couple and godparents sit at the wedding party table, so it stays one",
  weddingPartyOnly: "Bride, groom, and godparents must use the Wedding Party table",
  tableTwice: "Each table may appear only once",
  roomItemNotFound: "Room item not found",
  roomFull: "The room plan holds at most 200 items",

  // The event, venues and costs
  venueNotFound: "Venue not found",
  attireNotFound: "Attire not found",
  decorationNotFound: "Decoration not found",
  entertainmentNotFound: "Entertainment not found",
  photoVideoNotFound: "Photo/video service not found",
  expenseNotFound: "Expense not found",
  taskNotFound: "Task not found",
  momentNotFound: "Moment not found",
  noSuchVenue: "Selected venue does not exist",
  restaurantNeeded: "The event venue must be a restaurant",
  churchNeeded: "The religious ceremony needs a church or a restaurant",
  cityHallNeeded: "The civil ceremony needs a City Hall or a restaurant",
  venueInUse: "This venue is chosen on the Event page. Choose another venue there before changing its type.",
  namesNeeded: "An invitation needs the couple's names",
  priceNeeded: "Enter the price first: payments can't be added while it is 0",
  detailsNeeded: 'Fill in the details of an expense in the "Other" category',
  tooManyFees: "At most {most} fees per venue",
  yearNotLikely: "Check the year: a date must be between 2000 and 2100",
  rateInFuture: "The exchange rate can't be from a future day",
  paymentInFuture: "A payment can't be dated in the future",
  paymentsChanged: "These payments were changed elsewhere. Reload the page and try again.",
  paymentAboveZero: "A payment must be more than 0",
  budgetAboveZero: "The budget must be more than 0",

  // Receipts and files
  storageOff: "File storage is not connected",
  noReceiptAccess: "This account can't see receipts",
  noReceiptChanges: "This account can't add or remove receipts",
  fileNotFound: "File not found",
  paymentNotFound: "Payment not found",
  fileKindNotKept: "This isn't a photo, PDF or Word document the app can keep",
  fileEmpty: "The file is empty",
  fileTooLarge: "The file is larger than 8 MB",
  fileNotArrived: "The file did not arrive. Try again.",
  fileStays: "The file could not be deleted from the storage. Try again.",
  storageFull:
    "This wedding's storage for receipts is full. Permanently delete files you no longer need, or ask whoever runs the app for more space.",
  storageFullAsk:
    "This wedding's storage for receipts is full. Permanently delete files you no longer need, or ask for more space at {email}.",
  appStorageFull: "The storage for receipts is full. Remove files you no longer need, then try again.",
  adminOnlyStorage: "Only an admin can see the storage",
  masterOnlyStorage: "Only the master account can manage the storage",
  moreThanTheApp: "A wedding can't have more storage than the whole app",

  // The history
  changeNotFound: "History entry not found",
  alreadyUndone: "This change has already been reverted",
  guestsErased: "Deleted guests are erased for good and can't be brought back",
  fileErased: "This file was deleted for good and can't be brought back",
  fileOwnerDeleted: "What this file belonged to was deleted. Bring that back first.",
  changedSince: "These records were changed again afterwards. Revert the later changes first.",
  namedChangedSince: "{name} was changed again since then. Revert the newer change first.",
  tableChangedSince: "Table {number} was changed again since then. Revert the newer change first.",
  pairedSince: "{name} comes with {partner} now. Unlink them first.",
  numberTakenSince: "Table {number} is another table now. Change its number first.",
  parentsTableSince: "There is already another table for the parents. Delete it first.",
  weddingTableSince: "There is already another wedding table. Delete it first.",
  tableDeletedSince: "Table {number} was deleted since then. Bring it back first.",
  venueDeletedSince: 'The venue "{name}" was deleted since then. Bring it back first.',

  // What was typed
  empty: "Must not be empty",
  numberTooSmall: "The number must be at least {least}",
  numberNotAbove: "The number must be more than {least}",
  numberTooBig: "The number must be at most {most}",
  textTooLong: "The text can have at most {most} characters",
  notAnEmail: "Invalid email address",
  phoneCharacters: "Phone number contains unsupported characters",
  phoneDigits: "Phone number must contain between 7 and 15 digits",
  timeFormat: "Time must look like 16:30",
  webLink: "The link must start with http:// or https://",
  mapLink: "The map link must start with http:// or https://",
  nothingToChange: "Nothing to change",
  notValid: "A value is not valid",

  // Anything else
  savedBefore: "This was already saved the first time",
  notJson: "Request body must be valid JSON",
  conflict: "This change conflicts with an existing record",
  goneReference: "A referenced record does not exist",
  serverError: "Internal server error",
} as const;

export type RefusalCode = keyof typeof REFUSALS;

export type RefusalValues = Readonly<Record<string, string | number>>;

export interface Refusal {
  code: RefusalCode;
  /** What the text's braces stand for. */
  values?: RefusalValues;
  /** The field it is about, as the request names it. */
  field?: string;
}

/** A refusal in English, as the API says it. */
export const said = (code: RefusalCode, values: RefusalValues = {}): string =>
  REFUSALS[code].replace(/\{(\w+)\}/g, (braces, name: string) => String(values[name] ?? braces));
