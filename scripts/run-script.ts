import { ZodError } from "zod";

function reasonOf(error: unknown): unknown {
  if (error instanceof ZodError) return error.issues.map((issue) => issue.message).join("\n");
  return error instanceof Error ? error.message : error;
}

/** Runs a command's `main`: a failure is said in one line, and makes the command fail. */
export function runScript(main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    console.error(reasonOf(error));
    process.exit(1);
  });
}
