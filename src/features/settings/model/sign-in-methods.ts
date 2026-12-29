/** How this person can sign in (GET /api/auth/google/link). */
export interface SignInMethods {
  /** Whether this server knows Google at all. */
  available: boolean;
  /** The account's email; the Google account's while one is linked. */
  email: string | null;
  linked: boolean;
  has_password: boolean;
  /** Whether they have just shown Google it's them, to choose a first password. */
  confirmed: boolean;
}

/** What the server says to a wrong current password. */
export const WRONG_PASSWORD = "Current password is incorrect";
