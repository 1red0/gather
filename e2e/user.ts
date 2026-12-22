/** The login account the end-to-end tests create and sign in with. */
export const E2E_USER = { username: "e2e", password: "end to end test password" };

/** A view-only account, like the godparents': sees everything, changes nothing. */
export const E2E_VIEWER = { username: "e2e-nasi", password: "view only test password" };

/**
 * The accounts settings.spec.ts changes the password of, one per browser so
 * they don't sign each other out. View-only, as those may do it too.
 */
export const E2E_PASSWORD_USERS: Record<string, { username: string; password: string }> = {
  "desktop-chrome": { username: "e2e-parola-desktop", password: "first desktop password" },
  "iphone-safari": { username: "e2e-parola-iphone", password: "first iphone password" },
};
