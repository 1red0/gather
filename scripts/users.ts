/**
 * Manages login accounts in the database from DATABASE_URL.
 *
 *   pnpm user:add <username>        create a user (prompts for the password); the first
 *                                   account is always an admin
 *   pnpm user:add <username> --viewer
 *                                   create a view-only user (e.g. the godparents):
 *                                   sees every page and export, changes nothing
 *   pnpm user:role <username> admin|editor|viewer
 *                                   change what a user may do; admins also manage
 *                                   the members from the app
 *   pnpm user:receipts <username> none|see|manage
 *                                   let an account see the receipts of expenses, or also
 *                                   add and remove them (view-only accounts only see,
 *                                   admins always do both)
 *   pnpm user:budget <username> none|see
 *                                   let an account see the budget, prices, payments and
 *                                   gifts, or hide them (admins always see them)
 *   pnpm user:owner <username>      hand the wedding over to one of its members, who
 *                                   becomes its owner and an admin
 *   pnpm user:master <username>     make this the master account, which manages every
 *                                   wedding and every account, in place of the one there is
 *   pnpm user:passwd <username>     set a new password; signs the user out everywhere
 *   pnpm user:remove <username>     delete a user and their sessions
 *   pnpm user:list                  list users
 *
 * Passwords are read from a hidden prompt, or from stdin when piped
 * (`echo "$PASSWORD" | pnpm user:add anna`), never from the command line.
 */
import "./load-env";

import readline from "node:readline";

import { createDb, type DB, migrateToLatest, throwIfFailed } from "@/server/db";
import { describeDatabase, resolveDatabaseConfig } from "@/server/db/config";
import type { BudgetAccess, ReceiptAccess } from "@/shared/domain/enums";
import { passwordSchema } from "@/server/auth/schemas";
import { createUser } from "@/server/auth/new-accounts";
import { deleteUser, setMaster } from "@/server/auth/master";
import { listUsers, parseRole, setBudgetAccess, setOwner, setReceiptAccess, setRole } from "@/server/auth/memberships";
import { setPassword } from "@/server/auth/change-password";
import { itemAt } from "../src/shared/item-at";
import { runScript } from "./run-script";

function usage(): never {
  console.error(
    "Usage: pnpm user:add <username> [--viewer], pnpm user:passwd|user:owner|user:master|user:remove <username>, pnpm user:role <username> admin|editor|viewer, pnpm user:receipts <username> none|see|manage, pnpm user:budget <username> none|see, or pnpm user:list",
  );
  process.exit(1);
}

/** Reads one line without echoing it to the terminal. */
function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const output = rl as unknown as { _writeToOutput: (text: string) => void };
    let muted = false;
    output._writeToOutput = (text) => {
      if (!muted) process.stdout.write(text);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

async function readPiped(): Promise<string> {
  let data = "";
  for await (const chunk of process.stdin) data += String(chunk);
  return itemAt(data.split(/\r?\n/), 0);
}

async function readNewPassword(): Promise<string> {
  if (!process.stdin.isTTY) return readPiped();
  for (;;) {
    const first = await promptHidden("New password: ");
    const check = passwordSchema.safeParse(first);
    if (!check.success) {
      console.error(itemAt(check.error.issues, 0).message);
      continue;
    }
    if ((await promptHidden("Repeat password: ")) === first) return first;
    console.error("The passwords did not match. Try again.");
  }
}

interface Asked {
  db: DB;
  username: string;
  /** What comes after the username: a role, or what they may do with receipts or the budget. */
  choice: string;
  viewer: boolean;
}

const MADE = { admin: "admin", editor: "user", viewer: "view-only user" };

async function add({ db, username, viewer }: Asked): Promise<string> {
  const user = await createUser(db, username, await readNewPassword(), { role: viewer ? "viewer" : "editor" });
  return `Created ${MADE[user.role]} "${user.username}".`;
}

async function changeRole({ db, username, choice }: Asked): Promise<string> {
  const role = parseRole(choice);
  await setRole(db, username, role);
  return `"${username.toLowerCase()}" is now ${role === "viewer" ? "view-only" : `an ${role}`}.`;
}

async function list({ db }: Asked): Promise<string> {
  const users = await listUsers(db);
  if (!users.length) return "No users yet. Add one with: pnpm user:add <username>";
  return users
    .map((user) => {
      const lastLogin = user.lastLoginAt ? user.lastLoginAt.toISOString().slice(0, 16).replace("T", " ") : "never";
      const role = user.role === "viewer" ? "view-only" : user.role;
      return `  ${user.username.padEnd(24)} ${role.padEnd(10)} receipts: ${user.receipts.padEnd(7)} budget: ${user.budget.padEnd(5)} last login: ${lastLogin}${user.locked ? "  (locked)" : ""}`;
    })
    .join("\n");
}

/** What each command does, and then says. */
const COMMANDS = new Map<string, (asked: Asked) => Promise<string>>([
  ["add", add],
  ["role", changeRole],
  ["list", list],
  [
    "passwd",
    async ({ db, username }) => {
      await setPassword(db, username, await readNewPassword());
      return `Password changed for "${username.toLowerCase()}". Existing sessions were signed out.`;
    },
  ],
  [
    "owner",
    async ({ db, username }) => {
      await setOwner(db, username);
      return `The wedding now belongs to "${username.toLowerCase()}".`;
    },
  ],
  [
    "master",
    async ({ db, username }) => {
      await setMaster(db, username);
      return `"${username.toLowerCase()}" is now the master account.`;
    },
  ],
  [
    "receipts",
    async ({ db, username, choice }) => {
      await setReceiptAccess(db, username, choice as ReceiptAccess);
      return `Receipts for "${username.toLowerCase()}": ${choice}.`;
    },
  ],
  [
    "budget",
    async ({ db, username, choice }) => {
      await setBudgetAccess(db, username, choice as BudgetAccess);
      return `Budget and gifts for "${username.toLowerCase()}": ${choice}.`;
    },
  ],
  [
    "remove",
    async ({ db, username }) => {
      await deleteUser(db, username);
      return `Removed user "${username.toLowerCase()}".`;
    },
  ],
]);

const NEED_A_CHOICE = new Set(["role", "receipts", "budget"]);

type Words = [command: string, username: string, choice: string];

/** The command line, or how to write it when something is missing. */
function readCommand(args: string[]) {
  const viewer = args.includes("--viewer");
  const [name, username, choice] = [0, 1, 2].map((at) => args.filter((arg) => arg !== "--viewer")[at] ?? "") as Words;
  const run = COMMANDS.get(name) ?? usage();
  const isComplete = name === "list" || (username && (choice || !NEED_A_CHOICE.has(name)));
  if (!isComplete || (viewer && name !== "add")) usage();
  return { run, username, choice, viewer };
}

async function main() {
  const { run, ...asked } = readCommand(process.argv.slice(2));
  const config = resolveDatabaseConfig();
  console.log(`Database: ${describeDatabase(config)}`);
  const db = createDb(config);
  try {
    const { error } = await migrateToLatest(db, config.dialect);
    throwIfFailed(error);
    console.log(await run({ db, ...asked }));
  } finally {
    await db.destroy();
  }
}

runScript(main);
