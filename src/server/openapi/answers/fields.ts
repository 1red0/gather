/** The values that answers are made of. */
import { z } from "zod";

import {
  BUDGET_ACCESS,
  LETTERINGS,
  LOOKS,
  MATERIALS,
  PALETTES,
  RECEIPT_ACCESS,
  USER_ROLES,
} from "../../../shared/domain/enums";

/*
 * What the API answers with, for its OpenAPI definition: the `@response` in the
 * comments of the routes names these. Nothing in the app reads them.
 * `satisfies` ties each to the type its service returns, and the tests check
 * every answer they get against them (tests/support/api.ts), where a field that
 * isn't listed fails too. next-openapi-gen loads this file without knowing the
 * `@/` alias: only types are imported through it.
 */

export const id = z.int();

export const text = z.string().nullable();

export const count = z.int().nullable();

export const number = z.number().nullable();

export const day = z.iso.date();

export const time = z.string().nullable().describe("24-hour time, as 16:30.");

export const millis = z.int().describe("Milliseconds since 1970 (UTC).");

export const role = z.enum(USER_ROLES);

export const receipts = z.enum(RECEIPT_ACCESS).describe("What they may do with the files of expenses.");

export const budget = z
  .enum(BUDGET_ACCESS)
  .describe(
    "Whether they see prices, payments, the budget and the guests' gifts; the answers leave them out otherwise.",
  );

export const palette = z.enum(PALETTES);

export const look = z.enum(LOOKS);

export const lettering = z.enum(LETTERINGS);

export const material = z.enum(MATERIALS);

export const changeId = z.int().nullable().describe("The history entry to undo it by; null when nothing changed.");

export const temporaryPassword = z.string().describe("Temporary, and shown only this once.");
