/** How a script talks to the GitHub Actions run it is part of. */
import fs from "node:fs";

/** A value the workflow passes in `env:`; the step fails without it. */
export function fromEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined) throw new Error(`The workflow doesn't set ${name}.`);
  return value;
}

const append = (variable: string, line: string): void => {
  fs.appendFileSync(fromEnv(variable), `${line}\n`);
};

/** An output of the step, for the steps and jobs after it. */
export const setOutput = (name: string, value: string): void => {
  append("GITHUB_OUTPUT", `${name}=${value}`);
};

/** Says something in the log and on the run's page. */
export function tell(markdown: string): void {
  console.log(markdown);
  append("GITHUB_STEP_SUMMARY", markdown);
}

/** Fails the step, with the reason on the run's page. */
export function fail(reason: string): void {
  console.log(`::error::${reason}`);
  process.exitCode = 1;
}

export const wait = (seconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
