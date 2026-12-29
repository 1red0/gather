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

import { createDb, migrateToLatest } from "@/server/db";
import { describeDatabase, resolveDatabaseConfig } from "@/server/db/config";
import type { ReceiptAccess } from "@/shared/domain/enums";
import { HttpError } from "@/shared/errors";
import { passwordSchema } from "@/server/auth/schemas";
import { createUser } from "@/server/auth/new-accounts";
import { deleteUser, setMaster } from "@/server/auth/master";
import { listUsers, parseRole, setOwner, setReceiptAccess, setRole } from "@/server/auth/memberships";
import { setPassword } from "@/server/auth/change-password";
import { itemAt } from "../src/shared/item-at";

function usage(): never {
  console.error(
    "Usage: pnpm user:add <username> [--viewer], pnpm user:passwd|user:owner|user:master|user:remove <username>, pnpm user:role <username> admin|editor|viewer, pnpm user:receipts <username> none|see|manage, or pnpm user:list",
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
  for await (const chunk of process.stdin) data += chunk;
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

async function main() {
  const args = process.argv.slice(2);
  const viewer = args.includes("--viewer");
  const [command, username = "", roleArg = ""] = args.filter((arg) => arg !== "--viewer");
  if (!command || (command !== "list" && !username)) usage();
  if (viewer && command !== "add") usage();
  if ((command === "role" || command === "receipts") && !roleArg) usage();

  const config = resolveDatabaseConfig();
  console.log(`Database: ${describeDatabase(config)}`);
  const db = createDb(config);
  try {
    const { error } = await migrateToLatest(db, config.dialect);
    if (error) throw error;

    switch (command) {
      case "add": {
        const user = await createUser(db, username, await readNewPassword(), { role: viewer ? "viewer" : "editor" });
        console.log(
          `Created ${{ admin: "admin", editor: "user", viewer: "view-only user" }[user.role]} "${user.username}".`,
        );
        break;
      }
      case "passwd":
        await setPassword(db, username, await readNewPassword());
        console.log(`Password changed for "${username.toLowerCase()}". Existing sessions were signed out.`);
        break;
      case "role": {
        const role = parseRole(roleArg);
        await setRole(db, username, role);
        console.log(`"${username.toLowerCase()}" is now ${role === "viewer" ? "view-only" : `an ${role}`}.`);
        break;
      }
      case "owner":
        await setOwner(db, username);
        console.log(`The wedding now belongs to "${username.toLowerCase()}".`);
        break;
      case "master":
        await setMaster(db, username);
        console.log(`"${username.toLowerCase()}" is now the master account.`);
        break;
      case "receipts":
        await setReceiptAccess(db, username, roleArg as ReceiptAccess);
        console.log(`Receipts for "${username.toLowerCase()}": ${roleArg}.`);
        break;
      case "remove":
        await deleteUser(db, username);
        console.log(`Removed user "${username.toLowerCase()}".`);
        break;
      case "list": {
        const users = await listUsers(db);
        if (!users.length) console.log("No users yet. Add one with: pnpm user:add <username>");
        for (const user of users) {
          const lastLogin = user.lastLoginAt ? user.lastLoginAt.toISOString().slice(0, 16).replace("T", " ") : "never";
          console.log(
            `  ${user.username.padEnd(24)} ${(user.role === "viewer" ? "view-only" : user.role).padEnd(10)} receipts: ${user.receipts.padEnd(7)} last login: ${lastLogin}${user.locked ? "  (locked)" : ""}`,
          );
        }
        break;
      }
      default:
        usage();
    }
  } finally {
    await db.destroy();
  }
}

main().catch((error) => {
  if (error instanceof HttpError) console.error(error.detail);
  else if (error?.issues) console.error(error.issues.map((issue: { message: string }) => issue.message).join("\n"));
  else console.error(error);
  process.exit(1);
});
