/**
 * Runs once before all the tests (vitest.config.mts). On PostgreSQL, each worker gets a
 * database of its own next to TEST_DATABASE_URL's, so that the test files can run side by side.
 */
import { Client } from "pg";

import { workerDatabase } from "./worker-database";

interface Project {
  config: { maxWorkers: number };
}

async function inServer(url: string, work: (client: Client) => Promise<unknown>): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

export default async function setup({ config }: Project): Promise<(() => Promise<void>) | undefined> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return undefined;
  const names = Array.from({ length: config.maxWorkers }, (_, index) =>
    decodeURIComponent(new URL(workerDatabase(url, index + 1)).pathname.slice(1)),
  );
  const drop = (client: Client, name: string) =>
    client.query(`drop database if exists ${client.escapeIdentifier(name)} with (force)`);
  await inServer(url, async (client) => {
    for (const name of names) {
      await drop(client, name);
      await client.query(`create database ${client.escapeIdentifier(name)}`);
    }
  });
  return () =>
    inServer(url, async (client) => {
      for (const name of names) await drop(client, name);
    });
}
