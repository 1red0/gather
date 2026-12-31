import type { UserRole } from "./enums";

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
    /** The others in it, who lose the plan if it is deleted: admins first. */
    members: OtherMember[];
  }>;
}

/** Someone else in a wedding whose owner's account is deleted. */
export interface OtherMember {
  id: number;
  username: string;
  role: UserRole;
  /** Whether it can be left to them: not while their account is blocked. */
  can_take: boolean;
}

/** What happens to one of their weddings: it is left to a member, or it is deleted, by its name if there are others in it. */
export interface SettledWeddings {
  leave_weddings: Array<{ id: number; user_id: number }>;
  delete_weddings: Array<{ id: number; name?: string | undefined }>;
}
