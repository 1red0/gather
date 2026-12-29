import { spawnSync } from "node:child_process";

import { tell } from "./actions.ts";

/** Each half takes well under a minute; one that takes this long hangs, or has a slow mirror. */
const MOST_SECONDS = 180;
const TRIES = 4;

/** Where GitHub's runners name the servers that packages come from, the one nearest to them first. */
const MIRRORS = "/etc/apt/apt-mirrors.txt";

const PLAYWRIGHT = [process.execPath, "node_modules/@playwright/test/cli.js"];
const LIMIT = ["timeout", "--kill-after=10", String(MOST_SECONDS)];

/** Runs a command and tells whether it went well. */
type Run = (command: string, args: string[]) => boolean;

// Its output goes to the log, not into the step's result.
const runInLog: Run = (command, args) => spawnSync(command, args, { stdio: ["ignore", 2, 2] }).status === 0;

/** Does a part of the install, and starts again when a try fails or hangs. What was downloaded is kept. */
function insist(what: string, attempt: () => boolean, beforeNext: () => void = () => undefined): void {
  for (let count = 1; count <= TRIES; count++) {
    if (attempt()) return;
    tell(`Installing ${what} failed or took over ${MOST_SECONDS} seconds (try ${count} of ${TRIES}).`);
    beforeNext();
  }
  throw new Error(`${what} could not be installed in ${TRIES} tries.`);
}

/** Installs Playwright's browsers and the system packages they need. */
export function installBrowsers(browsers: string[], run: Run = runInLog): void {
  insist(
    "the browsers' system packages",
    // The limit runs as root too: from outside, it can't stop the package manager, whose lock then fails the next try.
    () => run("sudo", [...LIMIT, ...PLAYWRIGHT, "install-deps", ...browsers]),
    () => {
      // Finishes what a stopped try had started to set up.
      run("sudo", ["dpkg", "--configure", "-a"]);
      // The nearest server is sometimes so slow that no number of tries is enough: ask Ubuntu's own instead.
      run("sudo", ["sed", "--in-place", "/azure/d", MIRRORS]);
    },
  );
  insist("the browsers", () => {
    const [command = "", ...args] = [...LIMIT, ...PLAYWRIGHT, "install", ...browsers];
    return run(command, args);
  });
}
