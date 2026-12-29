/** The login account the end-to-end tests create and sign in with. */
export const E2E_USER = { username: "e2e", password: "end to end test password" };

/**
 * The master account, in no wedding (master.spec.ts). It is there before the
 * others sign in, or the first of them would become it.
 */
export const E2E_MASTER = { username: "e2e-principal", password: "master account test password" };

/** A view-only account, like the godparents': sees everything, changes nothing. */
export const E2E_VIEWER = { username: "e2e-nasi", password: "view only test password" };

/**
 * The accounts settings.spec.ts changes the password of: one per browser, so
 * they don't sign each other out, and per attempt, so a retry starts from a
 * password that hasn't changed yet. View-only, as those may do it too.
 */
export const passwordUser = (project: string, attempt: number) => ({
  username: `e2e-parola-${project}-${attempt}`,
  password: `first ${project} password`,
});

/** The accounts settings.spec.ts adds an email to, one per browser and attempt too. */
export const emailUser = (project: string, attempt: number) => ({
  username: `e2e-email-${project}-${attempt}`,
  password: `first ${project} password`,
});

/** The accounts settings.spec.ts changes the username of, one per browser and attempt too. */
export const renamedUser = (project: string, attempt: number) => ({
  username: `e2e-nume-${project}-${attempt}`,
  password: `first ${project} password`,
});

/** The accounts settings.spec.ts deletes, one per browser and attempt too. */
export const leavingUser = (project: string, attempt: number) => ({
  username: `e2e-pleaca-${project}-${attempt}`,
  password: `first ${project} password`,
});

/** All of them, made before the tests start. */
export const E2E_SETTINGS_USERS = ["desktop-chrome", "iphone-safari"].flatMap((project) =>
  [0, 1].flatMap((attempt) => [
    passwordUser(project, attempt),
    emailUser(project, attempt),
    renamedUser(project, attempt),
    leavingUser(project, attempt),
  ]),
);
