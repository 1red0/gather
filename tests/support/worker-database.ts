/** The address of one worker's own PostgreSQL database: TEST_DATABASE_URL's name with the worker's number. */
export function workerDatabase(url: string, worker: number | string): string {
  const own = new URL(url);
  own.pathname += `_${worker}`;
  return own.href;
}
