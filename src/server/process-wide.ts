/**
 * Keeps one of something for the whole server. Next.js builds pages and API
 * routes apart, each with its own copy of every module, but they run in one
 * process and share the database handle (src/server/db): what that handle reads
 * must be shared too, or it looks in the copy of whichever opened it first.
 */
export function shared<T>(name: string, make: () => T): T {
  const store = globalThis as unknown as Record<symbol, T | undefined>;
  return (store[Symbol.for(`gather.${name}`)] ??= make());
}
