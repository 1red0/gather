/** What a request's fields break, as refusals: from zod's words to the app's codes. */
import type { z } from "zod";

import { REFUSALS, type Refusal, type RefusalCode, type RefusalValues } from "@/shared/domain/refusals";

type Issue = z.core.$ZodIssue;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const PATTERNS = Object.entries(REFUSALS).map(([code, text]) => ({
  code: code as RefusalCode,
  pattern: new RegExp(`^${escaped(text).replace(/\\\{(\w+)\\\}/g, "(?<$1>.+)")}$`),
}));

/** The refusal a schema's own message stands for. */
function ownMessage(message: string): Pick<Refusal, "code" | "values"> | null {
  for (const { code, pattern } of PATTERNS) {
    const match = pattern.exec(message);
    if (match) return { code, ...(match.groups && { values: { ...match.groups } }) };
  }
  return null;
}

const withValues = (code: RefusalCode, values: RefusalValues) => ({ code, values });

/** The refusal for a rule that zod words itself. */
function zodRule(issue: Issue): Pick<Refusal, "code" | "values"> {
  const isNumber = "origin" in issue && (issue.origin === "number" || issue.origin === "int");
  if (issue.code === "too_small" && isNumber)
    return withValues(issue.inclusive ? "numberTooSmall" : "numberNotAbove", { least: Number(issue.minimum) });
  if (issue.code === "too_big" && isNumber) return withValues("numberTooBig", { most: Number(issue.maximum) });
  if (issue.code === "too_big" && issue.origin === "string")
    return withValues("textTooLong", { most: Number(issue.maximum) });
  return { code: "notValid" };
}

/** Each field that was refused, and why. */
export const refusedFields = (error: z.ZodError): Refusal[] =>
  error.issues.map((issue) => ({
    ...(ownMessage(issue.message) ?? zodRule(issue)),
    ...(issue.path.length > 0 && { field: issue.path.join(".") }),
  }));
