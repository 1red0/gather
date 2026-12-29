/** What deleting one's own account would take along (GET /api/auth/account). */
export interface OwnAccount {
  /** The master account can't be deleted: the app always has one. */
  master: boolean;
  /** Without one, confirming with Google stands in for it. */
  has_password: boolean;
  /** Whether they have just shown Google it's them. */
  confirmed: boolean;
  /** The weddings that are theirs to delete. */
  weddings: Array<{
    id: number;
    name: string;
    /** Whether it can stay without them: it has another admin to look after it. */
    can_stay: boolean;
  }>;
}
