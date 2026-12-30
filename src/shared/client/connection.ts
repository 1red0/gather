/** Without internet: telling it apart from what the server refuses, so that the screens can say it. */

const NAME = "NoConnection";

/** The error that says no answer came at all. */
export const noConnection = (cause: unknown): Error =>
  Object.assign(new Error("The server could not be reached", { cause }), { name: NAME });

/** Like `fetch`, but fails with `noConnection()` when no answer comes. */
export async function reach(address: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(address, init);
  } catch (cause) {
    throw noConnection(cause);
  }
}

/** Whether something failed because the server could not be reached. */
export const isNoConnection = (error: unknown): boolean => error instanceof Error && error.name === NAME;
