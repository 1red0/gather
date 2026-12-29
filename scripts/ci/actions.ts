/**
 * How a script talks to the GitHub Actions run it is part of. What it prints
 * is its result, which the workflow sends on (`>> "$GITHUB_OUTPUT"`); messages
 * for people go to the error stream, which only the log shows.
 */

/** A value the workflow passes in `env:`; the step fails without it. */
export function fromEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined) throw new Error(`The workflow doesn't set ${name}.`);
  return value;
}

/** An output of the step, for the steps and jobs after it. */
export function printOutput(name: string, value: string): void {
  if (/[\r\n]/.test(value)) throw new Error(`The output ${name} has more than one line.`);
  console.log(`${name}=${value}`);
}

/** Says something in the log and on the run's page. */
export function tell(message: string): void {
  console.error(`::notice::${message}`);
}

/** Fails the step, with the reason on the run's page. */
export function fail(reason: string): void {
  console.error(`::error::${reason}`);
  process.exitCode = 1;
}

export const wait = (seconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
