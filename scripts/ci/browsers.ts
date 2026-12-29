import { spawnSync } from "node:child_process";

import { tell } from "./actions.ts";

/** An install takes half a minute; one that takes this long hangs on a download. */
const MOST_SECONDS = 180;
const TRIES = 3;

/** Runs a command and tells whether it went well. */
type Run = (command: string, args: string[]) => boolean;

// Its output goes to the log, not into the step's result.
const runInLog: Run = (command, args) => spawnSync(command, args, { stdio: ["ignore", 2, 2] }).status === 0;

/** Installs Playwright's browsers, and starts again when a try fails or hangs. */
export function installBrowsers(browsers: string[], run: Run = runInLog): void {
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    // `timeout` stops everything the install started, the package manager it waits for included.
    const install = ["pnpm", "exec", "playwright", "install", "--with-deps", ...browsers];
    if (run("timeout", ["--kill-after=10", String(MOST_SECONDS), ...install])) return;
    tell(`Installing the browsers failed or took over ${MOST_SECONDS} seconds (try ${attempt} of ${TRIES}).`);
  }
  throw new Error(`The browsers could not be installed in ${TRIES} tries.`);
}
