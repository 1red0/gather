import { randomInt } from "node:crypto";

export interface PublicUser {
  id: number;
  username: string;
  /** Present while they still use a temporary password: they must choose their own first. */
  must_change_password?: true | undefined;
}

/** How long a temporary password works, if it isn't changed sooner. */
export const TEMP_PASSWORD_MS = 30 * 24 * 60 * 60 * 1000;

/** Letters and digits that can't be mistaken for one another when read or typed. */
const CLEAR_CHARACTERS = "abcdefghjkmnpqrstuvwxyz23456789";

/** A password to pass on to someone, e.g. "k7mp-x2qd-9thw-fr4e" (79 random bits). */
export function temporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => CLEAR_CHARACTERS[randomInt(CLEAR_CHARACTERS.length)]).join("");
  return [group(), group(), group(), group()].join("-");
}

export const mustChange = (user: {
  temp_password_expires_at?: number | string | null;
}): Pick<PublicUser, "must_change_password"> =>
  user.temp_password_expires_at == null ? {} : { must_change_password: true };
